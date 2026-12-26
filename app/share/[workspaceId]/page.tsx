import SharedShortlistReport from "@/components/studentstay/shared-shortlist-report";
import { buildSnapshot, loadWorkspace } from "@/lib/store";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ workspaceId: string }>;
  searchParams: Promise<{ pdf?: string }>;
};

export default async function ShareShortlistPage({
  params,
  searchParams,
}: PageProps) {
  const { workspaceId } = await params;
  const { pdf } = await searchParams;
  const state = await loadWorkspace(workspaceId);
  const snapshot = buildSnapshot(state);

  return (
    <SharedShortlistReport snapshot={snapshot} autoPrint={pdf === "1"} />
  );
}
