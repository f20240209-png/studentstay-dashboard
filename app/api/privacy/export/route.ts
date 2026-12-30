import { NextResponse } from "next/server";
import { exportStudentPrivacyBundle } from "@/lib/privacy";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import { sanitizeWorkspaceId } from "@/lib/validation";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex, nofollow",
};

export async function GET(request: Request) {
  const ip = clientIp(request);
  const perHour = rateLimit(`privacy:export:${ip}`, 10, 60 * 60_000);
  if (!perHour.ok) return tooManyRequests(perHour.retryAfterSec);

  try {
    const authUser = await getAuthenticatedUser();
    const workspaceId = authUser
      ? authUser.defaultWorkspaceId
      : sanitizeWorkspaceId(request.headers.get("x-workspace-id"));

    const bundle = await exportStudentPrivacyBundle({
      userId: authUser?.id ?? null,
      email: authUser?.email ?? null,
      displayName: authUser?.displayName ?? null,
      workspaceId,
    });

    const url = new URL(request.url);
    const asDownload = url.searchParams.get("download") === "1";

    return new NextResponse(JSON.stringify(bundle, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        ...NO_STORE_HEADERS,
        ...(asDownload
          ? {
              "Content-Disposition":
                'attachment; filename="homivo-my-data-export.json"',
            }
          : {}),
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to export personal data.",
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
