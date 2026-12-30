import assert from "node:assert/strict";
import fs from "node:fs/promises";
import ts from "typescript";

function toDataUrl(tsCode) {
  const js = ts.transpileModule(tsCode, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ES2022,
    },
  }).outputText;
  return `data:text/javascript;base64,${Buffer.from(js).toString("base64")}`;
}

const rawValidation = await fs.readFile(
  new URL("../lib/validation.ts", import.meta.url),
  "utf8"
);
const zodUrl = import.meta.resolve("zod");
const validation = await import(
  toDataUrl(
    rawValidation
      .replace(
        'import { NextResponse } from "next/server";',
        "const NextResponse = { json: (body, init) => ({ body, status: init?.status ?? 200 }) };"
      )
      .replace('from "zod"', `from "${zodUrl}"`)
  )
);

// 1. sanitizeWorkspaceId strips path traversal & injection chars
assert.equal(
  validation.sanitizeWorkspaceId("../../etc/passwd; DROP TABLE"),
  "etcpasswdDROPTABLE"
);
assert.equal(validation.sanitizeWorkspaceId("   "), "melbourne-demo-session");
assert.equal(validation.sanitizeWorkspaceId("ws-abc_123"), "ws-abc_123");

// 2. agentCommandSchema rejects empty & >1000 char prompts
assert.equal(validation.agentCommandSchema.safeParse({ message: "   " }).success, false);
assert.equal(
  validation.agentCommandSchema.safeParse({ message: "x".repeat(1001) }).success,
  false
);
assert.equal(
  validation.agentCommandSchema.safeParse({ message: "Compare #1 and #2" }).success,
  true
);

// 3. ttsRequestSchema bounds length and speakerRole
assert.equal(
  validation.ttsRequestSchema.safeParse({ text: "Hello", speakerRole: "HACKER" }).success,
  false
);
assert.equal(
  validation.ttsRequestSchema.safeParse({ text: "Hello", speakerRole: "AI_AGENT" }).success,
  true
);

// 4. workspaceActionSchema rejects out-of-bounds budgets, invalid actions & oversized arrays
assert.equal(
  validation.workspaceActionSchema.safeParse({ action: "drop_tables" }).success,
  false
);
assert.equal(
  validation.workspaceActionSchema.safeParse({
    action: "quick_inquire",
    propertyIds: Array.from({ length: 30 }, (_, i) => `P-${i}`),
  }).success,
  false
);
assert.equal(
  validation.workspaceActionSchema.safeParse({
    action: "complete_onboarding",
    preferences: { maxWeeklyBudget: 999999 },
  }).success,
  false
);
assert.equal(
  validation.workspaceActionSchema.safeParse({
    action: "complete_onboarding",
    profile: {
      name: "Anup",
      email: "anup@student.rmit.edu.au",
      personalPhone: "+61 400 000 000",
    },
    preferences: { campus: "rmit-city", maxWeeklyBudget: 450, groupSize: 2 },
  }).success,
  true
);

// 5. crmMutationSchema enforces valid stages & non-negative CPA
assert.equal(
  validation.crmMutationSchema.safeParse({
    action: "upsert_partner",
    partner: {
      id: "test",
      name: "Test Partner",
      partnerTier: "PBSA_OPERATOR",
      commissionModel: "$200",
      estimatedCpaAud: -50,
    },
  }).success,
  false
);
assert.equal(
  validation.crmMutationSchema.safeParse({
    action: "update_enquiry",
    enquiryId: "ws-1::KA-SB-YARRA",
    pipelineStage: "LEASE_SIGNED",
  }).success,
  true
);

console.log("PASS — zod API validation schemas & workspaceId sanitization verified.");
