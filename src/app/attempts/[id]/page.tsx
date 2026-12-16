import { TestScreen } from "@/components/test/test-screen";

export const metadata = { title: "Test · Nexus CBT" };

export default async function AttemptPage({ params }: PageProps<"/attempts/[id]">) {
  const { id } = await params;
  return <TestScreen attemptId={id} />;
}
