"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import ExperienceDetails from "../../components/ExperienceDetails.jsx";

export default function ExperiencePage() {
  return (
    <Suspense fallback={<div className="listing-detail-status">Loading experience…</div>}>
      <ExperiencePageContent />
    </Suspense>
  );
}

function ExperiencePageContent() {
  const searchParams = useSearchParams();
  const slug = searchParams.get("slug");

  if (!slug) {
    return <main className="listing-detail-page"><p className="listing-detail-error">Choose an experience to view its details.</p></main>;
  }

  return <ExperienceDetails slug={slug} />;
}
