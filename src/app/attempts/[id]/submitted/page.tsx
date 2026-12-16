import { redirect } from "next/navigation";

// Kept so old links keep working; results now live one route over.
export default async function SubmittedPage({ params }: PageProps<"/attempts/[id]/submitted">) {
  const { id } = await params;
  redirect(`/attempts/${id}/results`);
}
