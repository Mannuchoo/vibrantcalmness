import { Router } from "express";
import { query } from "../db.js";

export const reviewsRouter = Router();

function validReviewTarget(itemType, itemId) {
  return ["property", "tour"].includes(itemType) &&
    typeof itemId === "string" &&
    itemId.trim().length > 0 &&
    itemId.length <= 120;
}

reviewsRouter.get("/", async (req, res) => {
  const { itemType, itemId } = req.query;
  if (!validReviewTarget(itemType, itemId)) {
    return res.status(400).json({ error: "A valid listing type and ID are required." });
  }

  try {
    const [reviews, summary] = await Promise.all([
      query(
        `SELECT id, item_type, item_id, reviewer_name, rating, comment, created_at
         FROM listing_reviews
         WHERE item_type = $1 AND item_id = $2
         ORDER BY created_at DESC
         LIMIT 100`,
        [itemType, itemId.trim()]
      ),
      query(
        `SELECT COALESCE(AVG(rating), 0)::numeric(3,2) AS average_rating,
                COUNT(*)::int AS review_count
         FROM listing_reviews
         WHERE item_type = $1 AND item_id = $2`,
        [itemType, itemId.trim()]
      ),
    ]);

    return res.json({
      reviews: reviews.rows,
      averageRating: Number(summary.rows[0].average_rating),
      reviewCount: summary.rows[0].review_count,
    });
  } catch (error) {
    console.error("[listing reviews]", error);
    return res.status(500).json({ error: "Could not load listing reviews." });
  }
});

reviewsRouter.post("/", async (req, res) => {
  const { itemType, itemId, reviewerName, rating, comment } = req.body || {};
  const name = typeof reviewerName === "string" ? reviewerName.trim() : "";
  const message = typeof comment === "string" ? comment.trim() : "";

  if (!validReviewTarget(itemType, itemId) ||
      name.length < 1 || name.length > 80 ||
      !Number.isInteger(rating) || rating < 1 || rating > 5 ||
      message.length < 1 || message.length > 1200) {
    return res.status(400).json({
      error: "Provide a listing, name (up to 80 characters), rating from 1 to 5, and comment (up to 1200 characters).",
    });
  }

  try {
    const table = itemType === "property" ? "properties" : "tours";
    const listing = await query(`SELECT id FROM ${table} WHERE id = $1`, [itemId.trim()]);
    if (listing.rows.length === 0) {
      return res.status(404).json({ error: "The listing could not be found." });
    }

    const result = await query(
      `INSERT INTO listing_reviews (item_type, item_id, reviewer_name, rating, comment)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, item_type, item_id, reviewer_name, rating, comment, created_at`,
      [itemType, itemId.trim(), name, rating, message]
    );
    return res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error("[create listing review]", error);
    return res.status(500).json({ error: "Could not save your review." });
  }
});
