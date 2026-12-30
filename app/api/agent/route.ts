import { NextResponse } from "next/server";
import { redactSensitivePii } from "@/lib/ai-safety";
import { getActiveMelbourneCatalog } from "@/lib/listings-repo";
import { runMasterAgentCommand } from "@/lib/master-agent";
import { enforceDailyQuota, getRuntimeControls } from "@/lib/quotas";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { buildSnapshotAsync, loadWorkspace, saveWorkspace } from "@/lib/store";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import {
  agentCommandSchema,
  parseJsonBody,
  sanitizeWorkspaceId,
} from "@/lib/validation";

export async function POST(request: Request) {
  const ip = clientIp(request);
  const perMinute = rateLimit(`agent:min:${ip}`, 12, 60_000);
  if (!perMinute.ok) return tooManyRequests(perMinute.retryAfterSec);
  const perHour = rateLimit(`agent:hour:${ip}`, 120, 60 * 60_000);
  if (!perHour.ok) return tooManyRequests(perHour.retryAfterSec);

  try {
    const { map: controls } = await getRuntimeControls();
    if (!controls.ai_agent_enabled) {
      return NextResponse.json(
        { error: "Master AI Agent is temporarily paused by an administrator." },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }

    const authUser = await getAuthenticatedUser();
    const quota = await enforceDailyQuota({
      scopeKey: authUser ? `user:${authUser.id}` : `ip:${ip}`,
      metric: "agent_messages",
      authenticated: Boolean(authUser),
    });
    if (!quota.allowed) {
      return NextResponse.json(
        {
          error: authUser
            ? `Daily AI Agent limit reached (${quota.limit}/day). Resets at midnight Melbourne time.`
            : `Guest daily AI limit reached (${quota.limit}/day). Sign in for free to unlock higher daily limits.`,
        },
        { status: 429, headers: { "Cache-Control": "no-store" } }
      );
    }

    const workspaceId = authUser
      ? authUser.defaultWorkspaceId
      : sanitizeWorkspaceId(request.headers.get("x-workspace-id"));
    const parsed = await parseJsonBody(request, agentCommandSchema);
    if (!parsed.ok) return parsed.response;
    const text = parsed.data.message;

    const state = await loadWorkspace(workspaceId, authUser?.id);
    const { listings: activeCatalog } = await getActiveMelbourneCatalog();
    const safeStoredUserText = redactSensitivePii(text);
    const userMsgId = crypto.randomUUID();
    state.chatHistory.push({
      id: userMsgId,
      role: "user",
      text: safeStoredUserText,
      createdAt: new Date().toISOString(),
    });

    const result = await runMasterAgentCommand(state, text, activeCatalog);

    state.chatHistory.push({
      id: `${userMsgId}:reply`,
      role: "assistant",
      text: result.reply,
      createdAt: new Date().toISOString(),
      executedActions: result.executedActions,
      referencedPropertyIds: result.referencedPropertyIds,
    });

    await saveWorkspace(state, authUser?.id);
    return NextResponse.json({
      snapshot: await buildSnapshotAsync(state),
      executedActions: result.executedActions,
      referencedPropertyIds: result.referencedPropertyIds,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Master Agent could not process that command.",
      },
      { status: 500 }
    );
  }
}
