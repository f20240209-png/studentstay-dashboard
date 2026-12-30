import {
  buildJobIdempotencyKey,
  computeRetryBackoffMs,
  isMelbourneBusinessHours,
} from "./enquiry-state-machine";
import { getActiveMelbourneCatalog } from "./listings-repo";
import { getRuntimeControls, type RuntimeControlRow } from "./quotas";
import { loadWorkspace, saveWorkspace } from "./store";
import { createSupabaseCrmClient } from "./supabase-crm";
import type {
  CatalogListing,
  PropertyRuntimeState,
  SearchPreferences,
  UserProfile,
} from "./types";
import { getActiveVoiceProvider } from "./voice/provider";

export type JobQueueSummary = {
  queued: number;
  running: number;
  retryScheduled: number;
  completed: number;
  failed: number;
  melbourneBusinessHoursNow: boolean;
  activeProvider: "simulated" | "vapi";
  controls: RuntimeControlRow[];
};

export async function dispatchEnquiryJob(params: {
  workspaceId: string;
  userId?: string;
  listing: CatalogListing;
  profile: UserProfile;
  preferences: SearchPreferences;
  jobType: "OUTBOUND_ENQUIRY" | "OUTBOUND_CANCELLATION";
  existingState?: PropertyRuntimeState;
}): Promise<{
  ok: boolean;
  paused?: boolean;
  runtimeState?: PropertyRuntimeState;
  error?: string;
}> {
  const { map: controls } = await getRuntimeControls();
  if (!controls.voice_calls_enabled) {
    return {
      ok: false,
      paused: true,
      error: "Voice enquiries are temporarily paused by an administrator.",
    };
  }

  const provider = getActiveVoiceProvider(controls.live_vapi_enabled);
  const idempotencyKey = buildJobIdempotencyKey({
    workspaceId: params.workspaceId,
    propertyId: params.listing.id,
    jobType: params.jobType,
  });

  const supa = createSupabaseCrmClient(params.workspaceId);
  const now = new Date().toISOString();

  // Record job row in public.enquiry_jobs for observability & idempotency
  let jobId: string | null = null;
  if (supa) {
    const { data: inserted } = await supa
      .from("enquiry_jobs")
      .upsert(
        {
          idempotency_key: idempotencyKey,
          workspace_id: params.workspaceId,
          user_id: params.userId ?? null,
          property_id: params.listing.id,
          agency_phone: params.listing.agencyPhone || "",
          job_type: params.jobType,
          provider: provider.id,
          status: "RUNNING",
          attempts: 1,
          locked_at: now,
          payload: {
            propertyTitle: params.listing.title,
            suburb: params.listing.suburb,
            studentName: params.profile.name,
          },
          updated_at: now,
        },
        { onConflict: "idempotency_key" }
      )
      .select("id")
      .maybeSingle();

    jobId = inserted?.id ? String(inserted.id) : null;
  }

  try {
    const outcome =
      params.jobType === "OUTBOUND_CANCELLATION"
        ? await provider.placeCancellationCall({
            listing: params.listing,
            profile: params.profile,
            existingState: params.existingState,
          })
        : await provider.placeEnquiryCall({
            listing: params.listing,
            profile: params.profile,
            preferences: params.preferences,
          });

    if (supa && jobId) {
      await supa
        .from("enquiry_jobs")
        .update({
          status: outcome.asyncPending ? "RUNNING" : "COMPLETED",
          completed_at: outcome.asyncPending ? null : new Date().toISOString(),
          result: {
            providerCallId: outcome.providerCallId,
            headline: outcome.runtimeState.report?.headline ?? "",
            stage: outcome.runtimeState.stage,
          },
          updated_at: new Date().toISOString(),
        })
        .eq("id", jobId);
    }

    return { ok: true, runtimeState: outcome.runtimeState };
  } catch (error) {
    const errMsg =
      error instanceof Error ? error.message : "Voice job execution failed";
    if (supa && jobId) {
      const retryAt = new Date(
        Date.now() + computeRetryBackoffMs(1)
      ).toISOString();
      await supa
        .from("enquiry_jobs")
        .update({
          status: "RETRY_SCHEDULED",
          run_after: retryAt,
          last_error: errMsg.slice(0, 500),
          updated_at: new Date().toISOString(),
        })
        .eq("id", jobId);
    }
    return { ok: false, error: errMsg };
  }
}

/**
 * Drains due QUEUED / RETRY_SCHEDULED enquiry jobs with per-agency concurrency pacing
 * (at most 1 RUNNING call per agency_phone at any time).
 */
export async function processDueEnquiryJobs(limit = 10): Promise<{
  processed: number;
  completed: number;
  rescheduled: number;
  skippedAgencyBusy: number;
}> {
  const { map: controls } = await getRuntimeControls();
  if (!controls.voice_calls_enabled) {
    return { processed: 0, completed: 0, rescheduled: 0, skippedAgencyBusy: 0 };
  }

  const supa = createSupabaseCrmClient();
  if (!supa) {
    return { processed: 0, completed: 0, rescheduled: 0, skippedAgencyBusy: 0 };
  }

  const nowIso = new Date().toISOString();
  const [{ data: dueJobs }, { data: runningJobs }, catalog] = await Promise.all([
    supa
      .from("enquiry_jobs")
      .select("*")
      .in("status", ["QUEUED", "RETRY_SCHEDULED"])
      .lte("run_after", nowIso)
      .order("run_after", { ascending: true })
      .limit(limit),
    supa
      .from("enquiry_jobs")
      .select("agency_phone")
      .eq("status", "RUNNING"),
    getActiveMelbourneCatalog(),
  ]);

  const busyPhones = new Set(
    (runningJobs ?? [])
      .map((r) => String(r.agency_phone || "").trim())
      .filter(Boolean)
  );

  const provider = getActiveVoiceProvider(controls.live_vapi_enabled);
  let processed = 0;
  let completed = 0;
  let rescheduled = 0;
  let skippedAgencyBusy = 0;

  for (const job of dueJobs ?? []) {
    const phone = String(job.agency_phone || "").trim();
    if (phone && busyPhones.has(phone)) {
      skippedAgencyBusy += 1;
      continue;
    }
    if (phone) busyPhones.add(phone);

    processed += 1;
    const nextAttempts = Number(job.attempts ?? 0) + 1;
    const maxAttempts = Number(job.max_attempts ?? 3);

    try {
      const state = await loadWorkspace(
        String(job.workspace_id),
        job.user_id ? String(job.user_id) : undefined
      );
      const fullCatalog = [...state.customListings, ...catalog.listings];
      const listing = fullCatalog.find(
        (c) => c.id === String(job.property_id)
      );
      if (!listing) {
        await supa
          .from("enquiry_jobs")
          .update({
            status: "FAILED",
            attempts: nextAttempts,
            last_error: "Listing no longer exists in catalog.",
            updated_at: new Date().toISOString(),
          })
          .eq("id", job.id);
        continue;
      }

      const outcome =
        job.job_type === "OUTBOUND_CANCELLATION"
          ? await provider.placeCancellationCall({
              listing,
              profile: state.profile,
              existingState: state.propertyStates[listing.id],
            })
          : await provider.placeEnquiryCall({
              listing,
              profile: state.profile,
              preferences: state.preferences,
            });

      state.propertyStates[listing.id] = outcome.runtimeState;
      await saveWorkspace(
        state,
        job.user_id ? String(job.user_id) : undefined
      );

      await supa
        .from("enquiry_jobs")
        .update({
          status: "COMPLETED",
          attempts: nextAttempts,
          completed_at: new Date().toISOString(),
          result: { providerCallId: outcome.providerCallId },
          updated_at: new Date().toISOString(),
        })
        .eq("id", job.id);

      completed += 1;
    } catch (error) {
      const failedPermanently = nextAttempts >= maxAttempts;
      await supa
        .from("enquiry_jobs")
        .update({
          status: failedPermanently ? "FAILED" : "RETRY_SCHEDULED",
          attempts: nextAttempts,
          run_after: failedPermanently
            ? new Date().toISOString()
            : new Date(
                Date.now() + computeRetryBackoffMs(nextAttempts)
              ).toISOString(),
          last_error:
            error instanceof Error ? error.message.slice(0, 500) : "Job error",
          updated_at: new Date().toISOString(),
        })
        .eq("id", job.id);

      if (!failedPermanently) rescheduled += 1;
    }
  }

  return { processed, completed, rescheduled, skippedAgencyBusy };
}

export async function getJobQueueSummary(): Promise<JobQueueSummary> {
  const { rows: controls, map } = await getRuntimeControls();
  const supa = createSupabaseCrmClient();

  const empty: JobQueueSummary = {
    queued: 0,
    running: 0,
    retryScheduled: 0,
    completed: 0,
    failed: 0,
    melbourneBusinessHoursNow: isMelbourneBusinessHours(),
    activeProvider: map.live_vapi_enabled ? "vapi" : "simulated",
    controls,
  };

  if (!supa) return empty;

  const { data } = await supa
    .from("enquiry_jobs")
    .select("status")
    .limit(500);

  for (const row of data ?? []) {
    const st = String(row.status);
    if (st === "QUEUED") empty.queued += 1;
    else if (st === "RUNNING") empty.running += 1;
    else if (st === "RETRY_SCHEDULED") empty.retryScheduled += 1;
    else if (st === "COMPLETED") empty.completed += 1;
    else if (st === "FAILED") empty.failed += 1;
  }

  return empty;
}
