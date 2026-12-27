import { NextResponse } from "next/server";
import { runMasterAgentCommand } from "@/lib/master-agent";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { buildSnapshot, loadWorkspace, saveWorkspace } from "@/lib/store";

export async function POST(request: Request) {
  const ip = clientIp(request);
  const perMinute = rateLimit(`agent:min:${ip}`, 12, 60_000);
  if (!perMinute.ok) return tooManyRequests(perMinute.retryAfterSec);
  const perHour = rateLimit(`agent:hour:${ip}`, 120, 60 * 60_000);
  if (!perHour.ok) return tooManyRequests(perHour.retryAfterSec);

  try {
    const workspaceId =
      request.headers.get("x-workspace-id") || "melbourne-demo-session";
    const body = (await request.json()) as { message?: string };
    const text = typeof body.message === "string" ? body.message.trim().slice(0, 1000) : undefined;

    if (!text) {
      return NextResponse.json(
        { error: "Enter a command for your Master Agent." },
        { status: 400 }
      );
    }

    const state = await loadWorkspace(workspaceId);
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

    await saveWorkspace(state);
    return NextResponse.json({
      snapshot: buildSnapshot(state),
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
