import { Router } from "express";
import { pool, query } from "../db.js";
import { validatePhoneNumber } from "../../utils/phoneValidator.js";

export const photographyRouter = Router();

function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function validCoordinates(body) {
  const hasLatitude = body.latitude !== undefined && body.latitude !== null;
  const hasLongitude = body.longitude !== undefined && body.longitude !== null;
  if (hasLatitude !== hasLongitude) return false;
  if (!hasLatitude) return body.shareLocation !== true;
  return body.shareLocation === true &&
    typeof body.latitude === "number" && Number.isFinite(body.latitude) &&
    body.latitude >= -90 && body.latitude <= 90 &&
    typeof body.longitude === "number" && Number.isFinite(body.longitude) &&
    body.longitude >= -180 && body.longitude <= 180;
}

photographyRouter.get("/", async (req, res) => {
  const audience = typeof req.query.audience === "string" ? req.query.audience : "tourist";
  if (!["tourist", "host"].includes(audience)) {
    return res.status(400).json({ error: "Audience must be tourist or host." });
  }
  const destination = typeof req.query.destination === "string" ? req.query.destination.trim() : "";

  try {
    const result = await query(
      `SELECT * FROM photography_packages
       WHERE is_active = TRUE AND audience = $1
         AND ($2 = '' OR destination_slug IS NULL OR destination_slug = $2)
       ORDER BY price_kes, title`,
      [audience, destination]
    );
    return res.json(result.rows);
  } catch (error) {
    console.error("[photography packages]", error);
    return res.status(500).json({ error: "Could not load photography packages." });
  }
});

photographyRouter.post("/book", async (req, res) => {
  const body = req.body || {};
  const audience = body.audience;
  const packageSlug = typeof body.packageSlug === "string" ? body.packageSlug.trim() : "";
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const phoneValidation = validatePhoneNumber(body.phone);
  const scheduledDate = body.scheduledDate;
  const timeSlot = typeof body.timeSlot === "string" ? body.timeSlot.trim() : "";
  const location = typeof body.location === "string" ? body.location.trim() : "";
  const unitSize = typeof body.unitSize === "string" ? body.unitSize.trim() : "";
  const paymentOption = body.paymentOption || "full";
  const token = typeof body.idempotencyToken === "string" ? body.idempotencyToken.trim() : "";

  if (!["tourist", "host"].includes(audience) ||
      !packageSlug || packageSlug.length > 120 ||
      !name || name.length > 180 ||
      !phoneValidation.isValid ||
      (email && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)) ||
      !validDate(scheduledDate) ||
      !timeSlot || timeSlot.length > 60 ||
      (audience === "host" && (!location || location.length > 500 ||
        !unitSize || unitSize.length > 80)) ||
      (audience === "tourist" && location.length > 500) ||
      !["full", "deposit"].includes(paymentOption) ||
      !validCoordinates(body) ||
      (token && (token.length < 16 || token.length > 200))) {
    return res.status(400).json({
      error: !phoneValidation.isValid
        ? phoneValidation.error
        : "Provide a valid package, name, date, time slot and required shoot details.",
    });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    if (token) {
      const duplicate = await client.query(
        `SELECT b.*, pp.title AS photography_package_title
         FROM bookings b
         LEFT JOIN photography_packages pp ON pp.id = b.photography_package_id
         WHERE b.idempotency_token = $1`,
        [token]
      );
      if (duplicate.rows.length) {
        await client.query("COMMIT");
        return res.status(200).json({ booking: duplicate.rows[0], duplicate: true });
      }
    }

    const packageResult = await client.query(
      `SELECT * FROM photography_packages
       WHERE slug = $1 AND audience = $2 AND is_active = TRUE
       FOR SHARE`,
      [packageSlug, audience]
    );
    const photographyPackage = packageResult.rows[0];
    if (!photographyPackage) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "This photography package is not available." });
    }
    if (!photographyPackage.time_slots.includes(timeSlot)) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Choose an available time slot for this package." });
    }

    const dateCheck = await client.query(
      "SELECT $1::date >= CURRENT_DATE AS is_future",
      [scheduledDate]
    );
    if (!dateCheck.rows[0].is_future) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Choose today or a future date." });
    }

    const totalKes = Math.round(Number(photographyPackage.price_kes));
    if (!Number.isSafeInteger(totalKes) || totalKes < 1 || totalKes > 2147483647) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Could not calculate a valid booking total." });
    }
    if (totalKes <= 500 && paymentOption !== "full") {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Bookings of 500 KES or less require full payment." });
    }
    const amountDueKes = paymentOption === "deposit" ? Math.ceil(totalKes / 2) : totalKes;
    const result = await client.query(
      `INSERT INTO bookings
         (item_type, photography_package_id, photography_audience,
          photography_location, photography_unit_size, scheduled_date, time_slot,
          guest_count, guest_location_shared, latitude, longitude,
          idempotency_token, payment_option, amount_due_kes, name, email, phone,
          total_kes, gross_total)
       VALUES
         ('photography', $1, $2, $3, $4, $5, $6, 1, $7, $8, $9, $10,
          $11, $12, $13, $14, $15, $16, $16)
       RETURNING *`,
      [
        photographyPackage.id,
        audience,
        location || null,
        audience === "host" ? unitSize : null,
        scheduledDate,
        timeSlot,
        body.shareLocation === true,
        body.shareLocation === true ? body.latitude : null,
        body.shareLocation === true ? body.longitude : null,
        token || null,
        paymentOption,
        amountDueKes,
        name,
        email || null,
        phoneValidation.normalizedPhone,
        totalKes,
      ]
    );
    await client.query("COMMIT");
    return res.status(201).json({
      booking: { ...result.rows[0], photography_package_title: photographyPackage.title },
      duplicate: false,
      payment: { amount_due_kes: amountDueKes },
    });
  } catch (error) {
    await client.query("ROLLBACK");
    if (error.code === "23505" && token) {
      const duplicate = await query(
        `SELECT b.*, pp.title AS photography_package_title
         FROM bookings b
         LEFT JOIN photography_packages pp ON pp.id = b.photography_package_id
         WHERE b.idempotency_token = $1`,
        [token]
      );
      if (duplicate.rows.length) {
        return res.status(200).json({ booking: duplicate.rows[0], duplicate: true });
      }
    }
    console.error("[photography booking]", error);
    return res.status(500).json({ error: "Could not place photography booking." });
  } finally {
    client.release();
  }
});
