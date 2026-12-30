import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { resolveGeminiApiKey, resolveSupabaseConfig } from "./env";
import { getActiveMelbourneCatalog } from "./listings-repo";
import { MELBOURNE_CATALOG } from "./melbourne-catalog";
import { rankAndSelectTop15 } from "./scoring";
import { buildSuburbRecommendations } from "./suburb-advisor";
import {
  loadWorkspaceFromSupabase,
  syncWorkspaceToSupabaseCrm,
} from "./supabase-crm";
import type { CatalogListing, WorkspaceSnapshot, WorkspaceState } from "./types";

const GLOBAL_MEMORY_CACHE = (
  globalThis as unknown as { __studentStayWorkspaces?: Map<string, WorkspaceState> }
).__studentStayWorkspaces ?? new Map<string, WorkspaceState>();

(globalThis as unknown as { __studentStayWorkspaces?: Map<string, WorkspaceState> }).__studentStayWorkspaces =
  GLOBAL_MEMORY_CACHE;

function localStorePath(): string {
  if (process.env.VERCEL) {
    return path.join("/tmp", "homivo-workspaces.json");
  }
  return path.join(process.cwd(), ".data", "workspaces.json");
}

function readLocalFileMap(): Record<string, WorkspaceState> {
  try {
    const file = localStorePath();
    if (!existsSync(file)) return {};
    return JSON.parse(readFileSync(file, "utf8")) as Record<string, WorkspaceState>;
  } catch {
    return {};
  }
}

function writeLocalFileMap(record: Record<string, WorkspaceState>): void {
  try {
    const file = localStorePath();
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(record, null, 2), "utf8");
  } catch {
    // Serverless fallback handled via Supabase + GLOBAL_MEMORY_CACHE
  }
}

export function evictWorkspaceFromLocalCache(workspaceId: string): void {
  GLOBAL_MEMORY_CACHE.delete(workspaceId);
  try {
    const record = readLocalFileMap();
    if (workspaceId in record) {
      delete record[workspaceId];
      writeLocalFileMap(record);
    }
  } catch {
    // Ignore local file errors on read-only FS
  }
}

export function generateAiAgentPhone(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const mid = String(9010 + (hash % 89)).padStart(4, "0");
  const last = String(1100 + ((hash >>> 7) % 8800)).padStart(4, "0");
  return `+61 3 ${mid} ${last}`;
}

export function createDefaultWorkspace(workspaceId: string): WorkspaceState {
  const now = new Date().toISOString();
  const aiPhone = generateAiAgentPhone(workspaceId);

  return {
    workspaceId,
    updatedAt: now,
    totalCatalogSize: MELBOURNE_CATALOG.length,
    profile: {
      name: "",
      gender: "Prefer not to say",
      age: 21,
      email: "",
      personalPhone: "",
      aiAgentPhone: aiPhone,
      onboarded: false,
      locationGuideSeen: false,
    },
    preferences: {
      searchMode: "solo",
      groupSize: 1,
      searchScope: "all-melbourne",
      campus: "rmit-city",
      preferredSuburbs: [],
      maxWeeklyBudget: 450,
      preferredMoveIn: "2027-02-01",
      latestMoveIn: "2027-02-12",
      minLeaseWeeks: 26,
      maxLeaseWeeks: 52,
      roomType: "Any",
      privateBathroom: "Preferred",
      furnished: false,
      billsIncluded: "Preferred",
      weights: {
        budget: 35,
        location: 25,
        bills: 15,
        roomAndBath: 15,
        lease: 10,
      },
    },
    propertyStates: {},
    customListings: [],
    chatHistory: [],
    activityLog: [],
  };
}

export async function loadWorkspace(
  workspaceId: string,
  _userId?: string
): Promise<WorkspaceState> {
  const cleanId =
    workspaceId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "default-demo";

  const fromSupa = await loadWorkspaceFromSupabase(cleanId);
  if (fromSupa) {
    GLOBAL_MEMORY_CACHE.set(cleanId, fromSupa);
    return fromSupa;
  }

  const mem = GLOBAL_MEMORY_CACHE.get(cleanId);
  if (mem) return mem;

  const disk = readLocalFileMap()[cleanId];
  if (disk) {
    GLOBAL_MEMORY_CACHE.set(cleanId, disk);
    return disk;
  }

  // Return fresh in-memory workspace without writing empty guest sessions into CRM until user interacts
  const fresh = createDefaultWorkspace(cleanId);
  GLOBAL_MEMORY_CACHE.set(cleanId, fresh);
  return fresh;
}

export async function saveWorkspace(
  state: WorkspaceState,
  userId?: string
): Promise<WorkspaceState> {
  state.updatedAt = new Date().toISOString();
  state.totalCatalogSize = MELBOURNE_CATALOG.length + state.customListings.length;
  GLOBAL_MEMORY_CACHE.set(state.workspaceId, state);

  const disk = readLocalFileMap();
  disk[state.workspaceId] = state;
  writeLocalFileMap(disk);

  await syncWorkspaceToSupabaseCrm(state, { userId });

  return state;
}

export function buildSnapshot(
  state: WorkspaceState,
  catalogOverride?: {
    listings: CatalogListing[];
    source: "supabase-postgres" | "static-fallback";
    syncedAt: string;
  }
): WorkspaceSnapshot {
  if (!state.preferences.searchMode) {
    state.preferences.searchMode = "solo";
    state.preferences.groupSize = 1;
  }
  if (!state.preferences.searchScope) {
    state.preferences.searchScope =
      state.preferences.preferredSuburbs?.length > 0
        ? "selected-suburbs"
        : "all-melbourne";
  }
  if (!state.profile.gender) {
    state.profile.gender = "Prefer not to say";
  }
  const baseCatalog = catalogOverride?.listings ?? MELBOURNE_CATALOG;
  const fullCatalog = [...state.customListings, ...baseCatalog];
  const { top15, matchingListings, filteredCount, allScored } = rankAndSelectTop15(
    fullCatalog,
    state.preferences,
    state.propertyStates
  );
  const suburbRecommendations = buildSuburbRecommendations(
    fullCatalog,
    state.preferences
  );

  const allActiveEnquiries = allScored.filter(
    (p) => p.stage !== "RECOMMENDED"
  );

  return {
    workspaceId: state.workspaceId,
    updatedAt: state.updatedAt,
    totalCatalogSize: fullCatalog.length,
    filteredCount,
    profile: state.profile,
    preferences: state.preferences,
    suburbRecommendations,
    topMatches: top15,
    matchingListings,
    allActiveEnquiries,
    chatHistory: state.chatHistory,
    activityLog: state.activityLog.slice(0, 50),
    llmMode: resolveGeminiApiKey() ? "gemini-helium" : "built-in-engine",
    databaseMode: resolveSupabaseConfig()
      ? "supabase-postgres"
      : "local-fallback",
    listingsSource: catalogOverride?.source ?? "static-fallback",
    listingsSyncedAt: catalogOverride?.syncedAt,
  };
}

export async function buildSnapshotAsync(
  state: WorkspaceState
): Promise<WorkspaceSnapshot> {
  const catalog = await getActiveMelbourneCatalog();
  return buildSnapshot(state, catalog);
}
