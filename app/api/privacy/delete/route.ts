import { NextResponse } from "next/server";
import { deleteStudentPrivacyData } from "@/lib/privacy";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/rate-limit";
import {
  createServerSupabaseClient,
  getAuthenticatedUser,
} from "@/lib/supabase/server";
import {
  parseJsonBody,
  privacyDeleteSchema,
  sanitizeWorkspaceId,
} from "@/lib/validation";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex, nofollow",
};

export async function POST(request: Request) {
  const ip = clientIp(request);
  const perHour = rateLimit(`privacy:delete:${ip}`, 5, 60 * 60_000);
  if (!perHour.ok) return tooManyRequests(perHour.retryAfterSec);

  try {
    const parsed = await parseJsonBody(request, privacyDeleteSchema);
    if (!parsed.ok) return parsed.response;

    const authUser = await getAuthenticatedUser();
    const workspaceId = authUser
      ? authUser.defaultWorkspaceId
      : sanitizeWorkspaceId(request.headers.get("x-workspace-id"));

    const result = await deleteStudentPrivacyData({
      userId: authUser?.id ?? null,
      email: authUser?.email ?? null,
      displayName: authUser?.displayName ?? null,
      workspaceId,
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error ?? "Unable to delete data." },
        { status: result.statusCode ?? 400, headers: NO_STORE_HEADERS }
      );
    }

    // Sign out the user's Supabase Auth session cleanly after erasure
    if (authUser) {
      const supabase = await createServerSupabaseClient();
      if (supabase) {
        await supabase.auth.signOut().catch(() => {});
      }
    }

    return NextResponse.json(
      {
        ok: true,
        deletedWorkspaces: result.deletedWorkspaces,
        revokedShareLinks: result.revokedShareLinks,
        message:
          "Your Homivo search profile, enquiries, voice call transcripts, chat history, and share links have been permanently deleted.",
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to delete personal data.",
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
