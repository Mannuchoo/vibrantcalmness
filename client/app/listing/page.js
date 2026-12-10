"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import ListingDetails from "../../components/ListingDetails.jsx";

export default function ListingPage() {
  return (
    <Suspense fallback={<div className="listing-detail-status">Loading listing…</div>}>
      <ListingPageContent />
    </Suspense>
  );
}

function ListingPageContent() {
  const searchParams = useSearchParams();
  const itemType = searchParams.get("type");
  const itemId = searchParams.get("id");

  if (!itemType || !itemId) {
    return <main className="listing-detail-page"><p className="listing-detail-error">Choose a listing to view its details.</p></main>;
  }

  return <ListingDetails itemType={itemType} itemId={itemId} />;
}
