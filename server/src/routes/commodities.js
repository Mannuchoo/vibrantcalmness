import { Router } from "express";
import { query } from "../db.js";

export const commoditiesRouter = Router();

commoditiesRouter.get("/", async (req, res) => {
  try {
    const result = await query(
      `SELECT id, name, category, description, price_kes, image_url
       FROM commodities WHERE is_active = TRUE ORDER BY category, name`
    );
    res.json(result.rows);
  } catch (error) {
    console.error("[commodities]", error);
    res.status(500).json({ error: "Could not load commodities" });
  }
});
