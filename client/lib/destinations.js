export const DESTINATIONS = [
  { slug: "shanzu", name: "Shanzu", tag: "North Coast", copy: "Minutes from Mombasa Island, calm water, easy access to the city." },
  { slug: "watamu", name: "Watamu", tag: "Kilifi Coast", copy: "Coral reefs, turtles and Mida Creek — built for slower trips." },
  { slug: "diani", name: "Diani", tag: "South Coast", copy: "Long white sand, watersports and a lively strip after dark." },
  { slug: "mombasa-malindi-highway", name: "Mombasa–Malindi Highway", tag: "Coastal Corridor", copy: "Stays along the route for guests exploring more than one stretch." },
  { slug: "naivasha", name: "Naivasha", tag: "Great Rift Valley", copy: "Lakeside wildlife, birdlife and open Rift Valley scenery." },
];

export function destinationToLocationFilter(name) {
  if (name.includes("Shanzu")) return "Shanzu";
  if (name.includes("Watamu")) return "Watamu";
  if (name.includes("Diani")) return "Diani";
  if (name.includes("Naivasha")) return "Naivasha";
  if (name.includes("Mombasa")) return "Mombasa";
  return "all";
}

export function destinationSlugForLocation(location) {
  const normalized = String(location || "").trim().toLowerCase();
  if (normalized === "mombasa") return "mombasa-malindi-highway";
  if (normalized === "shanzu" || normalized === "watamu" || normalized === "diani" || normalized === "naivasha") {
    return normalized;
  }
  return "";
}
