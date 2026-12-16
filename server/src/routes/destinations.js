import { Router } from "express";
import { query } from "../db.js";
import { destinationMatchSql } from "../destinationFilter.js";

export const destinationsRouter = Router();

destinationsRouter.get("/", async (req, res) => {
  try {
    const result = await query(
      `SELECT d.*,
         (SELECT count(*)::int FROM properties p
          WHERE p.destination_slug = d.slug
             OR (p.destination_slug IS NULL
                 AND (
                   lower(regexp_replace(btrim(p.location), '[[:space:]–—]+', '-', 'g')) = d.slug
                   OR (d.slug = 'mombasa-malindi-highway' AND lower(btrim(p.location)) = 'mombasa')
                 ))
         ) AS stays_count,
         (SELECT count(*)::int FROM tours t
          WHERE t.destination_slug = d.slug
             OR (t.destination_slug IS NULL
                 AND (
                   lower(regexp_replace(btrim(t.location), '[[:space:]–—]+', '-', 'g')) = d.slug
                   OR (d.slug = 'mombasa-malindi-highway' AND lower(btrim(t.location)) = 'mombasa')
                 ))
         ) + (SELECT count(*)::int FROM experiences e
              WHERE e.destination_slug = d.slug AND e.is_active = TRUE
         ) AS activities_count,
         (SELECT count(*)::int FROM experiences e
          WHERE e.destination_slug = d.slug AND e.is_active = TRUE
         ) AS experiences_count
       FROM destinations d
       WHERE d.is_active = TRUE
       ORDER BY d.sort_order, d.name`
    );
    return res.json(result.rows);
  } catch (error) {
    console.error("[destinations]", error);
    return res.status(500).json({ error: "Could not load destinations." });
  }
});

destinationsRouter.get("/:slug", async (req, res) => {
  try {
    const vibe = typeof req.query.vibe === "string" && req.query.vibe.trim()
      ? req.query.vibe.trim()
      : null;
    const destinationResult = await query(
      `SELECT d.*,
         (SELECT count(*)::int FROM properties p
          WHERE p.destination_slug = d.slug
             OR (p.destination_slug IS NULL
                 AND (
                   lower(regexp_replace(btrim(p.location), '[[:space:]–—]+', '-', 'g')) = d.slug
                   OR (d.slug = 'mombasa-malindi-highway' AND lower(btrim(p.location)) = 'mombasa')
                 ))
         ) AS stays_count,
         (SELECT count(*)::int FROM tours t
          WHERE t.destination_slug = d.slug
             OR (t.destination_slug IS NULL
                 AND (
                   lower(regexp_replace(btrim(t.location), '[[:space:]–—]+', '-', 'g')) = d.slug
                   OR (d.slug = 'mombasa-malindi-highway' AND lower(btrim(t.location)) = 'mombasa')
                 ))
         ) + (SELECT count(*)::int FROM experiences e
              WHERE e.destination_slug = d.slug AND e.is_active = TRUE
         ) AS activities_count,
         (SELECT count(*)::int FROM experiences e
          WHERE e.destination_slug = d.slug AND e.is_active = TRUE
         ) AS experiences_count
       FROM destinations d
       WHERE d.slug = $1 AND d.is_active = TRUE`,
      [req.params.slug]
    );
    if (destinationResult.rows.length === 0) {
      return res.status(404).json({ error: "Destination not found." });
    }

    const destinationParams = [req.params.slug];
    let stayVibeFilter = "";
    if (vibe) {
      destinationParams.push(vibe);
      stayVibeFilter = ` AND p.vibe_tags @> ARRAY[$${destinationParams.length}]::text[]`;
    }
    const experienceParams = [req.params.slug];
    const photographyParams = [req.params.slug];
    let experienceVibeFilter = "";
    let photographyVibeFilter = "";
    if (vibe) {
      experienceParams.push(vibe);
      experienceVibeFilter = ` AND e.vibe_tags @> ARRAY[$${experienceParams.length}]::text[]`;
      photographyParams.push(vibe);
      photographyVibeFilter = ` AND pp.vibe_tags @> ARRAY[$${photographyParams.length}]::text[]`;
    }
    const [staysResult, activitiesResult, experiencesResult, photographyResult] = await Promise.all([
      query(
        `SELECT p.*,
           COALESCE((
             SELECT json_agg(json_build_object('url', m.url, 'alt', m.alt)
                             ORDER BY m.sort_order, m.created_at)
             FROM media m
             WHERE m.item_type = 'property' AND m.item_id = p.id::text
           ), '[]'::json) AS photos
         FROM properties p
         WHERE ${destinationMatchSql("p", "$1")}${stayVibeFilter}
         ORDER BY p.location, p.name`,
        destinationParams
      ),
      query(
        `SELECT t.*,
           COALESCE((
             SELECT json_agg(json_build_object('url', m.url, 'alt', m.alt)
                             ORDER BY m.sort_order, m.created_at)
             FROM media m
             WHERE m.item_type = 'tour' AND m.item_id = t.id::text
           ), '[]'::json) AS photos
         FROM tours t
         WHERE ${destinationMatchSql("t", "$1")}
         ORDER BY t.location, t.name`,
        [req.params.slug]
      ),
      query(
        `SELECT e.*
         FROM experiences e
         WHERE e.destination_slug = $1 AND e.is_active = TRUE${experienceVibeFilter}
         ORDER BY e.category, e.title`,
        experienceParams
      ),
      query(
        `SELECT pp.*
         FROM photography_packages pp
         WHERE pp.destination_slug = $1 AND pp.is_active = TRUE AND pp.audience = 'tourist'${photographyVibeFilter}
         ORDER BY pp.price_kes, pp.title`,
        photographyParams
      ),
    ]);

    return res.json({
      destination: destinationResult.rows[0],
      stays: staysResult.rows,
      activities: activitiesResult.rows,
      experiences: experiencesResult.rows,
      photography: photographyResult.rows,
    });
  } catch (error) {
    console.error("[destination]", error);
    return res.status(500).json({ error: "Could not load destination." });
  }
});
