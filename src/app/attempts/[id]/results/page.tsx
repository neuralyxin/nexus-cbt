import { ResultsScreen } from "@/components/results/results-screen";

export const metadata = { title: "Results · Nexus CBT" };

export default async function ResultsPage({ params }: PageProps<"/attempts/[id]/results">) {
  const { id } = await params;
  return <ResultsScreen attemptId={id} />;
}
