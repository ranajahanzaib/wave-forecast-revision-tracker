import { Suspense } from "react";
import HarbourProfileClient from "./HarbourProfileClient";

export default function HarbourProfilePage({
  params,
}: {
  params: Promise<{ siteId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="method-page">
          <span className="micro-label">HARBOUR PROFILE</span>
          <h1>Loading forecast archive…</h1>
        </main>
      }
    >
      <HarbourProfileClient params={params} />
    </Suspense>
  );
}
