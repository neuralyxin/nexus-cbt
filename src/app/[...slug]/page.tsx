import Link from "next/link";

// Phase 1 placeholder: dashboard links point at routes built in later phases.
export default async function ComingSoon({ params, searchParams }: { params: Promise<{ slug: string[] }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { slug } = await params;
  const query = await searchParams;
  return (
    <main className="mx-auto max-w-xl px-4 py-16">
      <h1 className="text-3xl font-semibold text-primary">Coming in a later phase</h1>
      <p className="mt-3 text-secondary">
        <code className="text-primary">/{slug.join("/")}</code> isn't built yet. The dashboard links here so the navigation can be tested.
      </p>
      {Object.keys(query).length > 0 ? (
        <pre className="mt-4 overflow-x-auto rounded-xl border border-border bg-surface p-4 text-sm text-secondary">{JSON.stringify(query, null, 2)}</pre>
      ) : null}
      <Link href="/" className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-brand px-4 text-sm font-medium text-bg">
        Back to dashboard
      </Link>
    </main>
  );
}
