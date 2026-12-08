import { Router } from "express";
import { query } from "../db.js";
import { requireVendor } from "../vendorAuth.js";

/**
 * Module 3 — Vendor Multi-Tenant Portals.
 *
 * All routes are protected by the per-vendor `x-vendor-token` header.
 * A single guide or host sees only their own inventory, media, calendar
 * blocks, bookings and payout summary.
 *
 *   GET  /api/vendor/profile                       vendor + commission rate
 *   GET  /api/vendor/listings                      vendor's properties + tours
 *   POST /api/vendor/media                         add a photo
 *   GET  /api/vendor/media/:itemType/:itemId        list photos
 *   DEL  /api/vendor/media/:id                      remove a photo
 *   POST /api/vendor/availability/block             block dates
 *   DEL  /api/vendor/availability/block/:id          unblock dates
 *   GET  /api/vendor/availability/:itemType/:itemId list blocks
 *   GET  /api/vendor/bookings                      bookings touching this vendor
 *   GET  /api/vendor/payouts                       gross / commission / net summary
 */
export const vendorRouter = Router({ mergeParams: true });

vendorRouter.use(requireVendor);

// GET /api/vendor/profile
vendorRouter.get("/profile", async (req, res) => {
  res.json(req.vendor);
});

// GET /api/vendor/listings
vendorRouter.get("/listings", async (req, res) => {
  try {
    const { itemType } = req.query;
    const propsP = itemType && itemType !== "tour"
      ? query("SELECT * FROM properties WHERE vendor_id = $1 ORDER BY location, name", [req.vendor.id])
      : Promise.resolve({ rows: [] });
    const toursP = itemType && itemType !== "property"
      ? query("SELECT * FROM tours WHERE vendor_id = $1 ORDER BY location, name", [req.vendor.id])
      : Promise.resolve({ rows: [] });
        const [props, tours] = await Promise.all([propsP, toursP]);
    res.json({ properties: props.rows, tours: tours.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load listings" });
  }
});
vendorRouter.post("/commodities", async (req, res) => {
  const { name, category, description, priceKes, imageUrl } = req.body;
  if (!name?.trim() || !category?.trim() || !description?.trim() ||
      !Number.isInteger(priceKes) || priceKes < 1) {
    return res.status(400).json({ error: "name, category, description and positive integer priceKes are required." });
  }
  try {
    const result = await query(
      `INSERT INTO commodities (vendor_id, name, category, description, price_kes, image_url)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [req.vendor.id, name.trim(), category.trim(), description.trim(), priceKes, imageUrl || null]
    );
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error("[vendor commodity]", error);
    res.status(500).json({ error: "Could not create commodity." });
  }
});

vendorRouter.post("/listings", async (req, res) => {
  const { itemType, id, name, location, type, price, blurb } = req.body;
  if (!["property", "tour"].includes(itemType) || !id?.trim() || !name?.trim() ||
      !location?.trim() || !type?.trim() || !Number.isInteger(price) || price < 1 || !blurb?.trim()) {
    return res.status(400).json({ error: "Valid listing details and itemType are required." });
  }
  try {
    const result = itemType === "property"
      ? await query(
          `INSERT INTO properties (id, vendor_id, name, location, type, price, blurb)
           VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
          [id.trim(), req.vendor.id, name.trim(), location.trim(), type.trim(), price, blurb.trim()]
        )
      : await query(
          `INSERT INTO tours (id, vendor_id, name, location, type, price, blurb)
           VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
          [id.trim(), req.vendor.id, name.trim(), location.trim(), type.trim(), price, blurb.trim()]
        );
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error("[vendor listing]", error);
    res.status(500).json({ error: "Could not create listing." });
  }
});

// --- MEDIA -----------------------------------------------------------------

// POST /api/vendor/media { itemType, itemId, url, alt }
vendorRouter.post("/media", async (req, res) => {
  const { itemType, itemId, url, alt } = req.body;
  if (!itemType || !itemId || !url) {
    return res.status(400).json({ error: "itemType, itemId and url are required" });
  }
  const owner = itemType === "tour"
    ? await query("SELECT vendor_id FROM tours WHERE id = $1", [itemId])
    : await query("SELECT vendor_id FROM properties WHERE id = $1", [itemId]);
  if (owner.rows.length === 0 || owner.rows[0].vendor_id !== req.vendor.id) {
    return res.status(403).json({ error: "Not your listing" });
  }
  const max = await query(
    "SELECT COALESCE(MAX(sort_order), 0) AS m FROM media WHERE item_type = $1 AND item_id = $2",
    [itemType, String(itemId)]
  );
  const result = await query(
    `INSERT INTO media (item_type, item_id, url, alt, sort_order)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [itemType, String(itemId), url, alt || null, Number(max.rows[0].m) + 1]
  );
  res.status(201).json(result.rows[0]);
});

// GET /api/vendor/media/:itemType/:itemId
vendorRouter.get("/media/:itemType/:itemId", async (req, res) => {
  const { itemType, itemId } = req.params;
  const result = await query(
    `SELECT id, url, alt, sort_order, created_at
     FROM media WHERE item_type = $1 AND item_id = $2
     ORDER BY sort_order, created_at`,
    [itemType, itemId]
  );
  res.json(result.rows);
});

// DELETE /api/vendor/media/:id  (ownership-safe)
vendorRouter.delete("/media/:id", async (req, res) => {
  const result = await query(
    `DELETE FROM media m
     WHERE m.id = $1
       AND (
         (m.item_type = 'property' AND EXISTS (
           SELECT 1 FROM properties p WHERE p.id = m.item_id AND p.vendor_id = $2))
         OR
         (m.item_type = 'tour' AND EXISTS (
           SELECT 1 FROM tours t WHERE t.id = m.item_id AND t.vendor_id = $2))
       )
     RETURNING id`,
    [req.params.id, req.vendor.id]
  );
    if (result.rows.length === 0) return res.status(404).json({ error: "Not found or not yours" });
  res.json({ deleted: result.rows[0].id });
});

// --- AVAILABILITY BLOCKS (interactive calendar) ----------------------------

// POST /api/vendor/availability/block { itemType, itemId, startDate, endDate, reason }
vendorRouter.post("/availability/block", async (req, res) => {
  const { itemType, itemId, startDate, endDate, reason } = req.body;
  if (!itemType || !itemId || !startDate || !endDate) {
    return res.status(400).json({ error: "itemType, itemId, startDate, endDate required" });
  }
  if (new Date(endDate) <= new Date(startDate)) {
    return res.status(400).json({ error: "endDate must be after startDate" });
  }
  const owner = itemType === "tour"
    ? await query("SELECT vendor_id FROM tours WHERE id = $1", [itemId])
    : await query("SELECT vendor_id FROM properties WHERE id = $1", [itemId]);
  if (owner.rows.length === 0 || owner.rows[0].vendor_id !== req.vendor.id) {
    return res.status(403).json({ error: "Not your listing" });
  }
  const result = await query(
    `INSERT INTO availability_blocks (item_type, item_id, start_date, end_date, reason)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [itemType, String(itemId), startDate, endDate, reason || null]
  );
  res.status(201).json(result.rows[0]);
});

// DELETE /api/vendor/availability/block/:id  (ownership-safe)
vendorRouter.delete("/availability/block/:id", async (req, res) => {
  const result = await query(
    `DELETE FROM availability_blocks ab
     WHERE ab.id = $1
       AND (
         (ab.item_type = 'property' AND EXISTS (
           SELECT 1 FROM properties p WHERE p.id = ab.item_id AND p.vendor_id = $2))
         OR
         (ab.item_type = 'tour' AND EXISTS (
           SELECT 1 FROM tours t WHERE t.id = ab.item_id AND t.vendor_id = $2))
       )
     RETURNING id`,
    [req.params.id, req.vendor.id]
  );
  if (result.rows.length === 0) return res.status(404).json({ error: "Not found or not yours" });
  res.json({ deleted: result.rows[0].id });
});

// GET /api/vendor/availability/:itemType/:itemId
vendorRouter.get("/availability/:itemType/:itemId", async (req, res) => {
  const { itemType, itemId } = req.params;
  const owner = itemType === "tour"
    ? await query("SELECT vendor_id FROM tours WHERE id = $1", [itemId])
    : await query("SELECT vendor_id FROM properties WHERE id = $1", [itemId]);
  if (owner.rows.length === 0 || owner.rows[0].vendor_id !== req.vendor.id) {
    return res.status(403).json({ error: "Not your listing" });
  }
    const result = await query(
    `SELECT id, item_type, item_id, start_date, end_date, reason, created_at
     FROM availability_blocks
     WHERE item_type = $1 AND item_id = $2
     ORDER BY start_date`,
    [itemType, itemId]
  );
  res.json(result.rows);
});

// --- BOOKINGS & PAYOUTS ----------------------------------------------------

// GET /api/vendor/bookings — bookings that include this vendor's items
vendorRouter.get("/bookings", async (req, res) => {
  try {
    const result = await query(
      `SELECT b.id, b.status, b.gross_total, b.commission_total, b.net_total,
              b.currency, b.created_at AS booked_at,
              bi.item_type, bi.item_id, bi.date_from, bi.date_to, bi.guests,
              bi.unit_price, bi.total_price
       FROM bookings b
       JOIN booking_items bi ON bi.booking_id = b.id
       WHERE ($1 = 'property' AND bi.item_type = 'property' AND EXISTS (
              SELECT 1 FROM properties p WHERE p.id = bi.item_id AND p.vendor_id = $2))
          OR ($1 = 'guide' AND bi.item_type = 'tour' AND EXISTS (
              SELECT 1 FROM tours t WHERE t.id = bi.item_id AND t.vendor_id = $2))
       ORDER BY b.created_at DESC`,
      [req.vendor.role === "host" ? "property" : "tour", req.vendor.id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load your bookings" });
  }
});

// GET /api/vendor/payouts — gross / commission / net + per-order breakdown
vendorRouter.get("/payouts", async (req, res) => {
  try {
    const summary = await query(
      `SELECT
         COALESCE(SUM(gross_amount), 0)      AS gross,
         COALESCE(SUM(commission_amount), 0)  AS commission,
         COALESCE(SUM(net_amount), 0)         AS net,
         COUNT(DISTINCT booking_id)          AS orders
       FROM vendor_earnings WHERE vendor_id = $1`,
      [req.vendor.id]
    );
    const detail = await query(
      `SELECT ve.gross_amount, ve.commission_amount, ve.net_amount,
              b.created_at AS booked_at, b.currency, b.status
       FROM vendor_earnings ve
       JOIN bookings b ON b.id = ve.booking_id
       WHERE ve.vendor_id = $1
       ORDER BY ve.created_at DESC`,
      [req.vendor.id]
    );
    res.json({ summary: summary.rows[0], earnings: detail.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load payouts" });
  }
});
