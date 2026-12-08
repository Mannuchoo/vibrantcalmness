import { Router } from "express";
import { query } from "../db.js";
import { destinationMatchSql } from "../destinationFilter.js";

/**
 * Module 1 — Dual-Search & Filtering Engine
 *
 * GET /api/search
 *
 * Queries an integrated availability index that unions properties and tours.
 * Supports independent or combined filters:
 *   ?location=     location tag filter (Mombasa, Naivasha, Shanzu, ...)
 *   ?destination=  destination slug filter (shanzu, watamu, diani, ...)
 *   ?type=         category filter (Studio, 1-3 Bedroom Apartment,
 *                  Luxury Villa, Tour Add-on) — repeatable for OR matching
 *   ?activity=     touring/activity filter (Kayaking & Canoeing, Sunset Dhow
 *                  Cruises, ...) — applies to tours only (the "Roam" index)
 *   ?checkIn=      ISO date (YYYY-MM-DD)
 *   ?checkOut=     ISO date (YYYY-MM-DD)
 *   ?q=            free-text search across name/blurb
 *
 * When a date range is supplied, items with overlapping availability_blocks
 * or active inventory_locks are excluded, so the index only returns truly
 * bookable inventory.
 */
export const searchRouter = Router();

const VALID_TYPES = [
  "Studio",
  "1-3 Bedroom Apartment",
  "Luxury Villa",
  "Tour Add-on",
];

function parseTypes(raw) {
  if (!raw) return null;
  const arr = Array.isArray(raw) ? raw : [raw];
  const types = arr.filter((t) => VALID_TYPES.includes(t));
  return types.length ? types : null;
}

function buildTextMatch(value, columns, startAt = 1) {
  const terms = value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return {
    conditions: terms.map((_, index) =>
      `position(lower($${startAt + index}) in lower(concat_ws(' ', ${columns.join(", ")}))) > 0`
    ),
    params: terms,
  };
}

/**
 * Build a WHERE clause + params for the availability index.
 *
 * Only the filters that are actually present are added to the query, which
 * keeps parameter types resolvable (an untyped null array breaks `ANY()`).
 * `table` and `itemType` are trusted constants ("properties"/"property"
 * or "tours"/"tour"), never user input.
 */
function buildWhere(table, itemType, filters) {
  const conds = [];
  const params = [];
  const p = (v) => {
    params.push(v);
    return `$${params.length}`;
  };

  if (filters.location) conds.push(`location = ${p(filters.location)}`);
  if (filters.destination) {
    conds.push(destinationMatchSql(table, p(filters.destination)));
  }

  if (filters.q) {
    const columns = table === "tours"
      ? ["name", "location", "type", "blurb", "activity"]
      : ["name", "location", "type", "blurb"];
    const textMatch = buildTextMatch(filters.q, columns, params.length + 1);
    conds.push(`(${textMatch.conditions.join(" AND ")})`);
    params.push(...textMatch.params);
  }

  if (filters.types) conds.push(`type = ANY(${p(filters.types)}::text[])`);

  // The "Roam" activity filter only makes sense on tours (properties have no
  // activity column), so it is applied solely to the tours branch.
  if (filters.activity && table === "tours") conds.push(`activity = ${p(filters.activity)}`);

  if (filters.checkIn && filters.checkOut) {
    const ci = p(filters.checkIn);
    const co = p(filters.checkOut);
    // Overlap rule: a block/lock [start, end) overlaps the search
    // range [checkIn, checkOut) when start < checkOut AND end > checkIn.
    conds.push(`NOT EXISTS (
      SELECT 1 FROM availability_blocks ab
      WHERE ab.item_type = '${itemType}' AND ab.item_id = ${table}.id
        AND ab.start_date < ${co}::date AND ab.end_date > ${ci}::date
    )`);
    conds.push(`NOT EXISTS (
      SELECT 1 FROM inventory_locks il
      WHERE il.item_type = '${itemType}' AND il.item_id = ${table}.id
        AND il.date_from < ${co}::date AND il.date_to > ${ci}::date
        AND il.expires_at > now()
    )`);
  }

  return { where: conds.length ? `WHERE ${conds.join(" AND ")}` : "", params };
}

searchRouter.get("/site", async (req, res) => {
  const term = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (!term || term.length > 120) {
    return res.status(400).json({ error: "Enter a search term between 1 and 120 characters." });
  }
  try {
    const propertyMatch = buildTextMatch(term, ["name", "location", "type", "blurb"]);
    const tourMatch = buildTextMatch(term, ["name", "location", "type", "blurb", "activity"]);
    const commodityMatch = buildTextMatch(term, ["name", "category", "description"]);
    const activityMatch = buildTextMatch(term, ["name", "description"]);
    const [properties, tours, commodities, activities] = await Promise.all([
      query(
        `SELECT id, name, location, type, price, blurb, image_url
         FROM properties
         WHERE ${propertyMatch.conditions.join(" AND ")}
         ORDER BY name LIMIT 30`,
        propertyMatch.params
      ),
      query(
        `SELECT id, name, location, type, price, blurb, activity, duration
         FROM tours
         WHERE ${tourMatch.conditions.join(" AND ")}
         ORDER BY name LIMIT 30`,
        tourMatch.params
      ),
      query(
        `SELECT id, name, category, description, price_kes, image_url
         FROM commodities
         WHERE is_active = TRUE
           AND ${commodityMatch.conditions.join(" AND ")}
         ORDER BY name LIMIT 30`,
        commodityMatch.params
      ),
      query(
        `SELECT id, name, description
         FROM tour_activities
         WHERE is_active = TRUE
           AND ${activityMatch.conditions.join(" AND ")}
         ORDER BY name LIMIT 30`,
        activityMatch.params
      ),
    ]);
    return res.json({
      properties: properties.rows,
      tours: tours.rows,
      commodities: commodities.rows,
      activities: activities.rows,
    });
  } catch (error) {
    console.error("[site search]", error);
    return res.status(500).json({ error: "Site search failed." });
  }
});

searchRouter.get("/", async (req, res) => {
  try {
    const filters = {
      location: req.query.location || null,
      destination: typeof req.query.destination === "string" ? req.query.destination : null,
      types: parseTypes(req.query.type),
      activity: req.query.activity || null,
      checkIn: req.query.checkIn || null,
      checkOut: req.query.checkOut || null,
      q: typeof req.query.q === "string" ? req.query.q.trim() || null : null,
    };

    const prop = buildWhere("properties", "property", filters);
    const tour = buildWhere("tours", "tour", filters);

    // An activity filter (the "Roam" index) only applies to tours — while it
    // is active we return no properties, so the results reflect the chosen
    // activity instead of every stay in the index.
    const [propResult, tourResult] = await Promise.all([
      filters.activity
        ? Promise.resolve({ rows: [] })
        : query(
            `SELECT id, name, location, type, price, blurb,
                    capacity, bedrooms, image_url, 'property' AS item_type
             FROM properties ${prop.where}
             ORDER BY location, name`,
            prop.params
          ),
      query(
        `SELECT id, name, location, type, price, blurb,
                duration, capacity, activity, 'tour' AS item_type
         FROM tours ${tour.where}
         ORDER BY location, name`,
        tour.params
      ),
    ]);

    res.json({
      properties: propResult.rows,
      tours: tourResult.rows,
      filters,
    });
  } catch (err) {
    console.error("[search]", err);
    res.status(500).json({ error: "Search failed" });
  }
});
