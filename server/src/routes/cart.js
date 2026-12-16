import { Router } from "express";
import { query, pool } from "../db.js";
import { cleanupExpiredLocks } from "../inventory.js";
import { validatePhoneNumber } from "../../utils/phoneValidator.js";

/**
 * Module 2 — Unified Booking & Cart System (checkout).
 *
 * POST /api/cart/checkout
 *   { sessionId, buyer: { name, email, phone, message },
 *     items: [ { itemType, itemId, dateFrom, dateTo, guests } ] }
 *
 * Flow:
 *   1. Purge expired locks.
 *   2. Verify active session locks match the requested items exactly.
 *   3. Resolve unit prices + owning vendor for each item.
 *   4. Compute gross / commission / net totals (per-vendor).
 *   5. In a transaction: insert booking + booking_items + vendor_earnings,
 *      then release the session's locks.
 */
export const cartRouter = Router();

function daysBetween(a, b) {
  return Math.round((new Date(b) - new Date(a)) / 86400000);
}

cartRouter.post("/checkout", async (req, res) => {
  const { sessionId, buyer, items } = req.body;
  if (!sessionId) return res.status(400).json({ error: "sessionId required" });
  let buyerPhone = null;
  if (buyer?.phone !== undefined && buyer.phone !== null &&
      !(typeof buyer.phone === "string" && !buyer.phone.trim())) {
    const phoneValidation = validatePhoneNumber(buyer.phone);
    if (!phoneValidation.isValid) return res.status(400).json({ error: phoneValidation.error });
    buyerPhone = phoneValidation.normalizedPhone;
  }
  if (!buyer || !buyer.name || (!buyer.email?.trim() && !buyer.phone?.trim())) {
    return res.status(400).json({ error: "Buyer name and contact required" });
  }
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: "items array required" });
  }

  try {
    await cleanupExpiredLocks();

        // --- 1. Lock validation -------------------------------------------------
    const lockRows = await query(
      `SELECT item_type, item_id,
              date_from::text AS date_from, date_to::text AS date_to, guests
       FROM inventory_locks
       WHERE session_id = $1 AND expires_at > now()`,
      [sessionId]
    );
    if (lockRows.rows.length === 0) {
      return res.status(409).json({
        error: "Your session expired — inventory has been released. Please re-add items and try again.",
      });
    }

    // Compare raw 'YYYY-MM-DD' strings on both sides (the client sends
    // ISO date strings; casting DATE columns to text yields the same format,
    // avoiding timezone drift from Date object round-tripping).
    const lockKey = (l) => `${l.item_type}:${l.item_id}:${l.date_from}:${l.date_to}`;
    const itemKey = (i) => `${i.itemType}:${i.itemId}:${i.dateFrom}:${i.dateTo}`;
    const lockSet = new Set(lockRows.rows.map(lockKey));

    if (lockRows.rows.length !== items.length) {
      return res.status(409).json({ error: "Cart items changed — please re-lock." });
    }
    for (const i of items) {
      if (!lockSet.has(itemKey(i))) {
        return res.status(409).json({
          error: "An item in your cart is no longer available. Please review and re-lock.",
        });
      }
    }

    // --- 2. Price + vendor resolution ---------------------------------------
    const priceMap = {};
    for (const i of items.filter((x) => x.itemType === "property")) {
      const r = await query("SELECT price, vendor_id FROM properties WHERE id = $1", [i.itemId]);
      if (r.rows.length === 0) return res.status(400).json({ error: `Unknown property ${i.itemId}` });
      priceMap[`property:${i.itemId}`] = r.rows[0];
    }
    for (const i of items.filter((x) => x.itemType === "tour")) {
      const r = await query("SELECT price, vendor_id FROM tours WHERE id = $1", [i.itemId]);
      if (r.rows.length === 0) return res.status(400).json({ error: `Unknown tour ${i.itemId}` });
      priceMap[`tour:${i.itemId}`] = r.rows[0];
    }
    for (const i of items.filter((x) => x.itemType === "experience")) {
      const r = await query(
        "SELECT price_per_person_kes AS price, max_guests, time_slots, NULL::uuid AS vendor_id FROM experiences WHERE id = $1 AND is_active = TRUE",
        [i.itemId]
      );
      if (r.rows.length === 0) return res.status(400).json({ error: `Unknown experience ${i.itemId}` });
      if (!Number.isInteger(i.guests) || i.guests < 1 || i.guests > r.rows[0].max_guests ||
          !r.rows[0].time_slots.includes(i.timeSlot)) {
        return res.status(400).json({ error: "Choose an available time and guest count for each experience." });
      }
      priceMap[`experience:${i.itemId}`] = r.rows[0];
    }
    for (const i of items.filter((x) => x.itemType === "photography")) {
      const r = await query(
        "SELECT price_kes AS price, time_slots, NULL::uuid AS vendor_id FROM photography_packages WHERE id = $1 AND is_active = TRUE",
        [i.itemId]
      );
      if (r.rows.length === 0) return res.status(400).json({ error: `Unknown photography package ${i.itemId}` });
      if (!r.rows[0].time_slots.includes(i.timeSlot)) {
        return res.status(400).json({ error: "Choose an available photography time slot." });
      }
      priceMap[`photography:${i.itemId}`] = r.rows[0];
    }

    // --- 3. Totals ----------------------------------------------------------
    let grossTotal = 0;
    const vendorGross = {}; // vendor_id -> cumulative gross
    const lineItems = items.map((i) => {
      const p = priceMap[`${i.itemType}:${i.itemId}`];
      let unitPrice, total, nights = 0;
      if (i.itemType === "property") {
        unitPrice = p.price;            // KES per night (whole property)
        nights = daysBetween(i.dateFrom, i.dateTo);
        total = unitPrice * nights;
      } else if (i.itemType === "photography") {
        unitPrice = Number(p.price);
        nights = 0;
        total = unitPrice;
      } else {
        unitPrice = p.price;            // KES per person
        nights = 0;
        total = unitPrice * (i.guests || 1);
      }
      grossTotal += total;
      if (p.vendor_id) vendorGross[p.vendor_id] = (vendorGross[p.vendor_id] || 0) + total;
      return { ...i, unitPrice, total, nights };
    });

    // Per-vendor commission (platform take) and net payout.
    const platformCommission = await Promise.all(
      Object.entries(vendorGross).map(async ([vendorId, gross]) => {
        const v = await query("SELECT commission_rate FROM vendors WHERE id = $1", [vendorId]);
        const rate = v.rows.length ? Number(v.rows[0].commission_rate) : 0.15;
        const commission = Math.round((gross * rate) * 100) / 100;
        return { vendorId, gross, commission, net: gross - commission };
      })
    );
    const commissionTotal = platformCommission.reduce((s, c) => s + c.commission, 0);

    // --- 4. Transaction -----------------------------------------------------
    const client = await pool.connect();
    try {
            await client.query("BEGIN");

      // Re-verify locks inside the tx (defensive double-check).
      const recheck = await client.query(
        `SELECT count(*) FROM inventory_locks
         WHERE session_id = $1 AND expires_at > now()`,
        [sessionId]
      );
      if (Number(recheck.rows[0].count) !== items.length) {
        await client.query("ROLLBACK");
        return res.status(409).json({ error: "Session expired — please re-lock inventory." });
      }

      const primary = items.find((i) => i.itemType === "property");
      const photoItem = items.find((i) => i.itemType === "photography");
      const paymentOption = grossTotal <= 500 ? "full" : "deposit";
      const amountDueKes = paymentOption === "full" ? grossTotal : Math.ceil(grossTotal / 2);
      const booking = await client.query(
        `INSERT INTO bookings
           (item_type, property_id, photography_package_id, add_photoshoot, photoshoot_slot,
            photoshoot_fee_kes, scheduled_date, time_slot, payment_option, amount_due_kes,
            name, email, phone, check_in, check_out, guests, message,
            gross_total, total_kes, commission_total, net_total, currency, session_id, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15,
                 $16, $17, $18, $18, $19, $20, $21, $22, 'pending_review')
         RETURNING *`,
        [
          primary ? "cart" : (photoItem ? "photography" : "cart"),
          primary?.itemId ?? null,
          photoItem?.itemId ?? null,
          Boolean(photoItem),
          photoItem?.timeSlot ?? null,
          photoItem ? priceMap[`photography:${photoItem.itemId}`].price : 0,
          photoItem?.dateFrom ?? null,
          photoItem?.timeSlot ?? null,
          paymentOption,
          amountDueKes,
          buyer.name.trim(),
          buyer.email?.trim() || null,
          buyerPhone,
          primary?.dateFrom || null,
          primary?.dateTo || null,
          primary?.guests || 1,
          buyer.message?.trim() || null,
          grossTotal,
          commissionTotal,
          Math.round((grossTotal - commissionTotal) * 100) / 100,
          "KES",
          sessionId,
        ]
      );

      for (const li of lineItems) {
        await client.query(
          `INSERT INTO booking_items
           (booking_id, item_type, item_id, date_from, date_to, guests, unit_price, total_price, time_slot)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [booking.rows[0].id, li.itemType, li.itemId, li.dateFrom, li.dateTo,
            li.guests || 1, li.unitPrice, li.total, li.timeSlot || null]
        );
      }

      for (const ec of platformCommission) {
        await client.query(
          `INSERT INTO vendor_earnings
           (booking_id, vendor_id, gross_amount, commission_amount, net_amount)
           VALUES ($1, $2, $3, $4, $5)`,
          [booking.rows[0].id, ec.vendorId, ec.gross, ec.commission, ec.net]
        );
      }

      // Release the locks that were just converted into a booking.
      await client.query("DELETE FROM inventory_locks WHERE session_id = $1", [sessionId]);

      await client.query("COMMIT");

      res.status(201).json({
        booking: booking.rows[0],
        items: lineItems,
        grossTotal,
        paymentOption,
        amountDueKes,
        commissionTotal,
        netTotal: Math.round((grossTotal - commissionTotal) * 100) / 100,
        earnings: platformCommission,
      });
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error("[checkout]", err);
    res.status(500).json({ error: "Checkout failed" });
  }
});
