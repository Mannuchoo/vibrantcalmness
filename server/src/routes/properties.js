import { Router } from "express";
import { query } from "../db.js";
import { destinationMatchSql } from "../destinationFilter.js";

export const propertiesRouter = Router();

// GET /api/properties?location=Diani&destination=diani
propertiesRouter.get("/", async (req, res) => {
  try {
    const { location } = req.query;
    const destination = typeof req.query.destination === "string" ? req.query.destination : null;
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
