import { Router } from "express";
import { query } from "../db.js";
import { destinationMatchSql } from "../destinationFilter.js";

export const propertiesRouter = Router();

// GET /api/properties?location=Diani&destination=diani
propertiesRouter.get("/", async (req, res) => {
  try {
    const { location } = req.query;
    const destination = typeof req.query.destination === "string" ? req.query.destination : null;
    const vibe = typeof req.query.vibe === "string" && req.query.vibe.trim() ? req.query.vibe.trim() : null;
    const conditions = [];
    const params = [];
    if (location) {
      params.push(location);
      conditions.push(`p.location = $${params.length}`);
    }
    if (destination) {
      params.push(destination);
      conditions.push(destinationMatchSql("p", `$${params.length}`));
    }
    if (vibe) {
      params.push(vibe);
      conditions.push(`p.vibe_tags @> ARRAY[$${params.length}]::text[]`);
    }
    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const result = await query(
      `SELECT p.*,
         COALESCE((
           SELECT json_agg(json_build_object('url', m.url, 'alt', m.alt)
                           ORDER BY m.sort_order, m.created_at)
           FROM media m
           WHERE m.item_type = 'property' AND m.item_id = p.id::text
         ), '[]'::json) AS photos
       FROM properties p ${where} ORDER BY p.location, p.name`,
      params
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load properties" });
  }
});

// GET /api/properties/:id/paired-experiences
propertiesRouter.get("/:id/paired-experiences", async (req, res) => {
  try {
    const result = await query(
      `SELECT paired.*
       FROM (
         SELECT 'experience'::text AS item_type, e.id::text AS id, e.slug,
                e.title, e.category AS label, e.summary,
                e.price_per_person_kes AS price_kes, e.duration_hours,
                e.vibe_tags, e.time_slots,
                (e.vibe_tags && p.vibe_tags) AS vibe_match
         FROM properties p
         JOIN experiences e ON e.destination_slug = p.destination_slug AND e.is_active = TRUE
         WHERE p.id = $1 AND p.destination_slug IS NOT NULL
         UNION ALL
         SELECT 'photography'::text AS item_type, pp.id::text AS id, pp.slug,
                pp.title, 'Photography'::text AS label, pp.summary,
                pp.price_kes, pp.duration_hours, pp.vibe_tags, pp.time_slots,
                (pp.vibe_tags && p.vibe_tags) AS vibe_match
         FROM properties p
         JOIN photography_packages pp
           ON pp.destination_slug = p.destination_slug AND pp.is_active = TRUE
         WHERE p.id = $1 AND pp.audience = 'tourist' AND p.destination_slug IS NOT NULL
       ) AS paired
       ORDER BY paired.vibe_match DESC NULLS LAST,
                CASE paired.item_type WHEN 'experience' THEN 0 ELSE 1 END,
                paired.title
       LIMIT 2`,
      [req.params.id]
    );
    return res.json(result.rows);
  } catch (error) {
    console.error("[paired experiences]", error);
    return res.status(500).json({ error: "Could not load paired experiences." });
  }
});

// GET /api/properties/:id
propertiesRouter.get("/:id", async (req, res) => {
  try {
    const result = await query(
      `SELECT p.*,
         COALESCE((
           SELECT json_agg(json_build_object('url', m.url, 'alt', m.alt)
                           ORDER BY m.sort_order, m.created_at)
           FROM media m
           WHERE m.item_type = 'property' AND m.item_id = p.id::text
         ), '[]'::json) AS photos
       FROM properties p WHERE p.id = $1`,
      [req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: "Not found" });
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load property" });
  }
});
