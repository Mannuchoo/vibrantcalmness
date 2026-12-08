import { Router } from "express";
import { query } from "../db.js";
import { destinationMatchSql } from "../destinationFilter.js";

/**
 * Tours (excursion add-ons) read endpoint.
 *
 * GET /api/tours?location=Naivasha&destination=naivasha
 *   Public listing of tours. Filtered by location and/or destination when provided.
 */
export const toursRouter = Router();

toursRouter.get("/activities", async (req, res) => {
  try {
    const result = await query(
      "SELECT name FROM tour_activities WHERE is_active = TRUE ORDER BY name"
    );
    return res.json(result.rows.map((row) => row.name));
  } catch (error) {
    console.error("[tour activities]", error);
    return res.status(500).json({ error: "Could not load tour activities." });
  }
});

toursRouter.get("/", async (req, res) => {
  try {
    const { location } = req.query;
    const destination = typeof req.query.destination === "string" ? req.query.destination : null;
    const conditions = [];
    const params = [];
    if (location) {
      params.push(location);
      conditions.push(`t.location = $${params.length}`);
    }
    if (destination) {
      params.push(destination);
      conditions.push(destinationMatchSql("t", `$${params.length}`));
    }
    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const result = await query(
      `SELECT t.*,
         COALESCE((
           SELECT json_agg(json_build_object('url', m.url, 'alt', m.alt)
                           ORDER BY m.sort_order, m.created_at)
           FROM media m
           WHERE m.item_type = 'tour' AND m.item_id = t.id::text
         ), '[]'::json) AS photos
       FROM tours t ${where} ORDER BY t.location, t.name`,
      params
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load tours" });
  }
});

toursRouter.get("/:id", async (req, res) => {
  try {
    const result = await query(
      `SELECT t.*,
         COALESCE((
           SELECT json_agg(json_build_object('url', m.url, 'alt', m.alt)
                           ORDER BY m.sort_order, m.created_at)
           FROM media m
           WHERE m.item_type = 'tour' AND m.item_id = t.id::text
         ), '[]'::json) AS photos
       FROM tours t WHERE t.id = $1`,
      [req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: "Not found" });
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load tour" });
  }
});
