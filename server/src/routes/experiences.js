import { Router } from "express";
import { query } from "../db.js";

export const experiencesRouter = Router();

function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

experiencesRouter.get("/", async (req, res) => {
  try {
    const conditions = ["e.is_active = TRUE"];
    const params = [];
    if (typeof req.query.destination === "string" && req.query.destination.trim()) {
      params.push(req.query.destination.trim());
      conditions.push(`e.destination_slug = $${params.length}`);
    }
    if (typeof req.query.category === "string" && req.query.category.trim()) {
      params.push(req.query.category.trim());
      conditions.push(`e.category = $${params.length}`);
    }
    if (typeof req.query.vibe === "string" && req.query.vibe.trim()) {
      params.push(req.query.vibe.trim());
      conditions.push(`e.vibe_tags @> ARRAY[$${params.length}]::text[]`);
    }

    const result = await query(
      `SELECT e.*,
              d.name AS destination_name,
              d.region_tag AS destination_region_tag
       FROM experiences e
       LEFT JOIN destinations d ON d.slug = e.destination_slug
       WHERE ${conditions.join(" AND ")}
       ORDER BY d.sort_order NULLS LAST, e.category, e.title`,
      params
    );
    return res.json(result.rows);
  } catch (error) {
    console.error("[experiences]", error);
    return res.status(500).json({ error: "Could not load experiences." });
  }
});

experiencesRouter.get("/:slug", async (req, res) => {
  const date = typeof req.query.date === "string" ? req.query.date : null;
  if (date && !validDate(date)) {
    return res.status(400).json({ error: "Provide a date in YYYY-MM-DD format." });
  }
  try {
    const result = await query(
      `SELECT e.*,
              CASE WHEN d.slug IS NULL THEN NULL ELSE
                json_build_object(
                  'slug', d.slug,
                  'name', d.name,
                  'region_tag', d.region_tag,
                  'headline', d.headline
                )
              END AS destination,
              COALESCE((
                SELECT json_agg(
                  json_build_object(
                    'time_slot', slots.time_slot,
                    'remaining_capacity', GREATEST(
                      e.max_guests - COALESCE((
                        SELECT SUM(b.guest_count)
                        FROM bookings b
                        WHERE b.experience_id = e.id
                          AND b.item_type = 'experience'
                          AND b.scheduled_date = $2::date
                          AND b.time_slot = slots.time_slot
                          AND b.status IN ('pending_review', 'approved', 'confirmed', 'scheduled')
                      ), 0),
                      0
                    )
                  )
                  ORDER BY slots.position
                )
                FROM unnest(e.time_slots) WITH ORDINALITY AS slots(time_slot, position)
              ), '[]'::json) AS available_time_slots
       FROM experiences e
       LEFT JOIN destinations d ON d.slug = e.destination_slug
       WHERE e.slug = $1 AND e.is_active = TRUE`,
      [req.params.slug, date]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Experience not found." });
    }
    return res.json(result.rows[0]);
  } catch (error) {
    console.error("[experience]", error);
    return res.status(500).json({ error: "Could not load experience." });
  }
});
