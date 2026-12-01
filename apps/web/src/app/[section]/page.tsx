import ResearchSection from "@/components/ResearchSection";
import Link from "next/link";

const sections = new Set([
  "revisions",
  "stability",
  "lead-time",
  "models",
  "harbours",
  "thresholds",
  "verification",
  "data-explorer",
  "sources",
]);
export function generateStaticParams() {
  return [...sections].map((section) => ({ section }));
}
export default async function SectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  if (!sections.has(section))
    return (
      <main className="method-page">
        <span className="micro-label">NOT FOUND</span>
        <h1>Research view not found</h1>
        <Link className="method-link" href="/observatory">
          Return to the observatory →
        </Link>
      </main>
    );
  return <ResearchSection section={section} />;
}
