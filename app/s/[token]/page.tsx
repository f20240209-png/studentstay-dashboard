import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import HomeyLogo from "@/components/studentstay/homey-logo";
import SharedShortlistReport from "@/components/studentstay/shared-shortlist-report";
import { resolveActiveShareLink } from "@/lib/share-links";
import { buildSnapshotAsync, loadWorkspace } from "@/lib/store";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ pdf?: string }>;
};

export default async function SecureSharedShortlistPage({
  params,
  searchParams,
}: PageProps) {
  const { token } = await params;
  const { pdf } = await searchParams;

  const resolved = await resolveActiveShareLink(token);
  if (!resolved) {
    return (
      <div className="min-h-screen bg-[#F7F6F0] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-[#FCFBF8] border border-[#E3E5DC] p-8 text-center space-y-4 shadow-2xs">
          <div className="flex justify-center">
            <HomeyLogo />
          </div>
          <div className="mx-auto h-11 w-11 rounded-full bg-[#FCF3E6] flex items-center justify-center">
            <ShieldAlert className="h-5 w-5 text-[#9A4E12]" />
          </div>
          <h1 className="text-xl font-extrabold text-[#26322E]">
            Share Link Expired or Revoked
          </h1>
          <p className="text-xs text-[#576660] leading-relaxed">
            This read-only Homivo shortlist link has either expired, been revoked
            by the student, or is invalid. Ask them to generate a fresh link
            from their Homivo dashboard.
          </p>
          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-full bg-[#3D8B74] hover:bg-[#327662] px-5 py-2.5 text-xs font-extrabold text-white transition"
          >
            Explore Homivo Melbourne →
          </Link>
        </div>
      </div>
    );
  }

  const state = await loadWorkspace(resolved.workspaceId);
  const snapshot = await buildSnapshotAsync(state);

  // Minimize PII & never expose the underlying workspaceId on public read-only links
  const safeSnapshot = {
    ...snapshot,
    workspaceId: "shared-readonly",
    profile: {
      ...snapshot.profile,
      email: "",
      personalPhone: "",
    },
  };

  return (
    <SharedShortlistReport snapshot={safeSnapshot} autoPrint={pdf === "1"} />
  );
}
