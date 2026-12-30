import { NextResponse } from "next/server";
import { runMasterAgentCommand } from "@/lib/master-agent";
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
    const authUser = await getAuthenticatedUser();
    const workspaceId = authUser
      ? authUser.defaultWorkspaceId
      : sanitizeWorkspaceId(request.headers.get("x-workspace-id"));
    const parsed = await parseJsonBody(request, agentCommandSchema);
    if (!parsed.ok) return parsed.response;
    const text = parsed.data.message;

    const state = await loadWorkspace(workspaceId, authUser?.id);
    const userMsgId = crypto.randomUUID();
    state.chatHistory.push({
      id: userMsgId,
      role: "user",
      text,
      createdAt: new Date().toISOString(),
    });

    const result = await runMasterAgentCommand(state, text);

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
