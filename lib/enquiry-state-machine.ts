import type { CrmPipelineStage } from "./crm-types";

const ALLOWED_TRANSITIONS: Record<CrmPipelineStage, CrmPipelineStage[]> = {
  ENQUIRED: ["CALL_IN_PROGRESS", "REPORT_READY", "CANCELLED_BY_AI"],
  CALL_IN_PROGRESS: ["REPORT_READY", "CANCELLED_BY_AI"],
  REPORT_READY: [
    "SHORTLISTED",
    "INSPECTION_BOOKED",
    "LEASE_SIGNED",
    "CANCELLED_BY_AI",
  ],
  SHORTLISTED: [
    "REPORT_READY",
    "INSPECTION_BOOKED",
    "LEASE_SIGNED",
    "CANCELLED_BY_AI",
  ],
  INSPECTION_BOOKED: ["SHORTLISTED", "LEASE_SIGNED", "CANCELLED_BY_AI"],
  LEASE_SIGNED: ["LEASE_SIGNED"],
  CANCELLED_BY_AI: ["REPORT_READY", "SHORTLISTED"],
};

export function canTransitionPipelineStage(
  from: CrmPipelineStage,
  to: CrmPipelineStage
): boolean {
  if (from === to) return true;
  return (ALLOWED_TRANSITIONS[from] ?? []).includes(to);
}

export function buildJobIdempotencyKey(params: {
  workspaceId: string;
  propertyId: string;
  jobType: "OUTBOUND_ENQUIRY" | "OUTBOUND_CANCELLATION" | "INBOUND_CALLBACK";
  bucket?: string;
}): string {
  const dayBucket = params.bucket ?? new Date().toISOString().slice(0, 10);
  return `${params.workspaceId}::${params.propertyId}::${params.jobType}::${dayBucket}`;
}

/**
 * Checks whether a given timestamp falls inside Melbourne agency business hours
 * (Monday–Saturday, 09:00–17:30 Australia/Melbourne).
 */
export function isMelbourneBusinessHours(date = new Date()): boolean {
  const formatter = new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Melbourne",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const weekday = parts.find((p) => p.type === "weekday")?.value ?? "Mon";
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 12);
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);

  if (weekday === "Sun") return false;
  const mins = hour * 60 + minute;
  return mins >= 9 * 60 && mins <= 17 * 60 + 30;
}

export function computeRetryBackoffMs(attempts: number): number {
  const clamped = Math.min(6, Math.max(1, attempts));
  return Math.pow(2, clamped) * 60 * 1000;
}
