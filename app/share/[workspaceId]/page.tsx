import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import HomeyLogo from "@/components/studentstay/homey-logo";
import SharedShortlistReport from "@/components/studentstay/shared-shortlist-report";
import { buildSnapshot, loadWorkspace } from "@/lib/store";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ workspaceId: string }>;
  searchParams: Promise<{ pdf?: string }>;
};

export default async function LegacyShareShortlistPage({
  params,
  searchParams,
}: PageProps) {
  const { workspaceId } = await params;
  const { pdf } = await searchParams;

  // Security upgrade (Week 3): Only public showcase demo workspaces remain viewable by ID.
  // Real student shortlists require a revocable cryptographic token via /s/[token].
  if (!workspaceId.startsWith("ws-showcase-")) {
    return (
      <div className="min-h-screen bg-[#F7F6F0] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-[#FCFBF8] border border-[#E3E5DC] p-8 text-center space-y-4 shadow-2xs">
          <div className="flex justify-center">
            <HomeyLogo />
          </div>
          <div className="mx-auto h-11 w-11 rounded-full bg-[#EAF4F0] flex items-center justify-center">
            <ShieldCheck className="h-5 w-5 text-[#3D8B74]" />
          </div>
          <h1 className="text-xl font-extrabold text-[#26322E]">
            Upgraded to Secure Revocable Links
          </h1>
          <p className="text-xs text-[#576660] leading-relaxed">
            For student privacy, Homivo no longer exposes raw workspace IDs in
            public share URLs. Open your Homivo dashboard and click{" "}
            <strong>Share PDF</strong> to create a revocable, expiring link.
          </p>
          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-full bg-[#3D8B74] hover:bg-[#327662] px-5 py-2.5 text-xs font-extrabold text-white transition"
          >
            Go to Homivo →
          </Link>
        </div>
      </div>
    );
  }

  const state = await loadWorkspace(workspaceId);
  const snapshot = buildSnapshot(state);

  const safeSnapshot = {
    ...snapshot,
    workspaceId: "showcase-readonly",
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
