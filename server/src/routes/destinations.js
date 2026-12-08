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

    const [staysResult, activitiesResult, experiencesResult] = await Promise.all([
      query(
        `SELECT p.*,
           COALESCE((
             SELECT json_agg(json_build_object('url', m.url, 'alt', m.alt)
                             ORDER BY m.sort_order, m.created_at)
             FROM media m
             WHERE m.item_type = 'property' AND m.item_id = p.id::text
           ), '[]'::json) AS photos
         FROM properties p
         WHERE ${destinationMatchSql("p", "$1")}
         ORDER BY p.location, p.name`,
        [req.params.slug]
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
         WHERE e.destination_slug = $1 AND e.is_active = TRUE
         ORDER BY e.category, e.title`,
        [req.params.slug]
      ),
    ]);

    return res.json({
      destination: destinationResult.rows[0],
      stays: staysResult.rows,
      activities: activitiesResult.rows,
      experiences: experiencesResult.rows,
    });
  } catch (error) {
    console.error("[destination]", error);
    return res.status(500).json({ error: "Could not load destination." });
  }
});
