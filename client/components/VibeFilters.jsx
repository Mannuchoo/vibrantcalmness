"use client";

export const VIBE_TAGS = [
  "Quiet Creek & Mangroves",
  "White-Sand Beachfront",
  "Golden-Hour Portrait Spots",
  "Coral Reef & Snorkeling",
];

export default function VibeFilters({ value, onChange }) {
  return (
    <div className="vibe-filter-row" role="group" aria-label="Filter by coastal mood">
      <button type="button" className={`vibe-filter-pill${value ? "" : " active"}`}
        aria-pressed={!value} onClick={() => onChange("")}>All Moods</button>
      {VIBE_TAGS.map((tag) => (
        <button type="button" key={tag}
          className={`vibe-filter-pill${value === tag ? " active" : ""}`}
          aria-pressed={value === tag} onClick={() => onChange(tag)}>{tag}</button>
      ))}
    </div>
  );
}
