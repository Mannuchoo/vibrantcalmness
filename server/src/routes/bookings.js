import { Router } from "express";
import { pool, query } from "../db.js";
import { requireAdmin } from "../adminAuth.js";
import { requireVerifiedAdmin } from "../verifiedAdmin.js";
import { updateBookingWorkflow } from "../bookingWorkflow.js";
import { validatePhoneNumber } from "../../utils/phoneValidator.js";

export const bookingsRouter = Router();

function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

async function createExperienceBooking(req, res) {
  const body = req.body || {};
  const experienceSlug = typeof body.experienceSlug === "string" ? body.experienceSlug.trim() : "";
  const { name, email, phone, scheduledDate, timeSlot, paymentOption } = body;
  const guestCount = body.guestCount;
  let token = body.idempotencyToken || req.header("idempotency-key");
  const phoneValidation = validatePhoneNumber(phone);
  if (!phoneValidation.isValid) {
    return res.status(400).json({ error: phoneValidation.error });
  }
  if (typeof token !== "string" || token.trim().length < 16 || token.length > 200) {
    return res.status(400).json({ error: "Provide an idempotency token between 16 and 200 characters." });
  }
  token = token.trim();
  if (!experienceSlug || experienceSlug.length > 120 ||
      typeof name !== "string" || !name.trim() || name.trim().length > 180 ||
      typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      email.trim().length > 254 ||
      !validDate(scheduledDate) ||
      typeof timeSlot !== "string" || !timeSlot.trim() || timeSlot.length > 40 ||
      !Number.isInteger(guestCount) || guestCount < 1 || guestCount > 30 ||
      !["full", "deposit"].includes(paymentOption) ||
      (body.pickupRequested !== undefined && typeof body.pickupRequested !== "boolean") ||
      (body.shareGuestLocation !== undefined && typeof body.shareGuestLocation !== "boolean")) {
    return res.status(400).json({ error: "Provide a valid experience, guest name, email, phone, date, time slot, guest count and payment option." });
  }

  const pickupRequested = body.pickupRequested === true;
  const shareGuestLocation = body.shareGuestLocation === true;
  const guestLocationShared = pickupRequested || shareGuestLocation;
  const requiresLocation = guestLocationShared;
  const hasLatitude = body.latitude !== undefined && body.latitude !== null;
  const hasLongitude = body.longitude !== undefined && body.longitude !== null;
  const latitude = hasLatitude ? body.latitude : null;
  const longitude = hasLongitude ? body.longitude : null;
  if ((hasLatitude !== hasLongitude) ||
      (hasLatitude && (typeof latitude !== "number" || !Number.isFinite(latitude) || latitude < -90 || latitude > 90)) ||
      (hasLongitude && (typeof longitude !== "number" || !Number.isFinite(longitude) || longitude < -180 || longitude > 180)) ||
      (requiresLocation && !hasLatitude) ||
      (hasLatitude && !guestLocationShared)) {
    return res.status(400).json({
      error: "Valid browser location coordinates are required when pickup or location sharing is selected; provide latitude and longitude together.",
    });
  }

  const client = await pool.connect();
  let booking;
  let amountDueKes;
  try {
    await client.query("BEGIN");
    const duplicate = await client.query(
      `SELECT b.*, e.title AS experience_title, pp.title AS photography_package_title
       FROM bookings b
       LEFT JOIN experiences e ON e.id = b.experience_id
       LEFT JOIN photography_packages pp ON pp.id = b.photography_package_id
       WHERE b.idempotency_token = $1`,
      [token]
    );
    if (duplicate.rows.length) {
      await client.query("ROLLBACK");
      booking = duplicate.rows[0];
      return res.status(200).json({
        booking,
        duplicate: true,
        payment: { prompt_status: booking.payment_prompt_status },
      });
    }

    const experienceResult = await client.query(
      `SELECT id, slug, title, price_per_person_kes, time_slots, max_guests, pickup_available
       FROM experiences WHERE slug = $1 AND is_active = TRUE FOR SHARE`,
      [experienceSlug]
    );
    const experience = experienceResult.rows[0];
    if (!experience) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "This experience is not available." });
    }
    if (!experience.time_slots.includes(timeSlot.trim())) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Choose an available time slot for this experience." });
    }
    if (pickupRequested && !experience.pickup_available) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Pickup is not available for this experience." });
    }
    if (guestCount > experience.max_guests) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: `This experience accepts at most ${experience.max_guests} guests per booking.` });
    }
    const dateCheck = await client.query("SELECT $1::date >= CURRENT_DATE AS is_future", [scheduledDate]);
    if (!dateCheck.rows[0].is_future) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Choose today or a future date." });
    }

    const totalKes = Math.round(Number(experience.price_per_person_kes) * guestCount);
    if (!Number.isSafeInteger(totalKes) || totalKes < 1 || totalKes > 2147483647) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Could not calculate a valid booking total." });
    }
    if (totalKes <= 500 && paymentOption !== "full") {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Bookings of 500 KES or less require full payment." });
    }
    amountDueKes = paymentOption === "deposit" ? Math.ceil(totalKes / 2) : totalKes;

    const resourceKey = `${experience.id}:${scheduledDate}:${timeSlot.trim()}`;
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))",
      ["experience", resourceKey]
    );
    const capacityResult = await client.query(
      `SELECT COALESCE(SUM(guest_count), 0)::int AS reserved
       FROM bookings
       WHERE experience_id = $1 AND item_type = 'experience'
         AND scheduled_date = $2::date AND time_slot = $3
         AND status IN ('pending_review', 'approved', 'confirmed', 'scheduled')`,
      [experience.id, scheduledDate, timeSlot.trim()]
    );
    if (capacityResult.rows[0].reserved + guestCount > experience.max_guests) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "There are not enough places left in that time slot. Please choose another slot or fewer guests." });
    }

    const result = await client.query(
      `INSERT INTO bookings
         (item_type, experience_id, scheduled_date, time_slot, guest_count,
           pickup_requested, guest_location_shared, latitude, longitude, idempotency_token, payment_option,
          amount_due_kes, name, email, phone, guests, total_kes, gross_total)
       VALUES
          ('experience', $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $4, $15, $15)
       RETURNING *`,
      [
         experience.id, scheduledDate, timeSlot.trim(), guestCount, pickupRequested,
         guestLocationShared, latitude, longitude, token, paymentOption, amountDueKes,
         name.trim(), email.trim(), phoneValidation.normalizedPhone, totalKes,
      ]
    );
    booking = { ...result.rows[0], experience_title: experience.title };
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    if (error.code === "23505") {
      const duplicate = await query(
        `SELECT b.*, e.title AS experience_title, pp.title AS photography_package_title
         FROM bookings b
         LEFT JOIN experiences e ON e.id = b.experience_id
         LEFT JOIN photography_packages pp ON pp.id = b.photography_package_id
         WHERE b.idempotency_token = $1`,
        [token]
      );
      if (duplicate.rows.length) {
        return res.status(200).json({
          booking: duplicate.rows[0],
          duplicate: true,
          payment: { prompt_status: duplicate.rows[0].payment_prompt_status },
        });
      }
    }
    console.error("[experience booking]", error);
    return res.status(500).json({ error: "Could not place experience booking." });
  } finally {
    client.release();
  }

  let promptStatus = booking.payment_prompt_status;
  if (process.env.PAYMENT_PROMPT_URL) {
    try {
      const response = await fetch(process.env.PAYMENT_PROMPT_URL, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(process.env.PAYMENT_API_TOKEN
            ? { authorization: `Bearer ${process.env.PAYMENT_API_TOKEN}` }
            : {}),
        },
        body: JSON.stringify({
          bookingId: booking.id,
          itemType: "experience",
          phone: phoneValidation.normalizedPhone,
          amountKes: amountDueKes,
          paymentOption,
        }),
      });
      if (!response.ok) throw new Error(`Payment provider returned HTTP ${response.status}`);
      const providerResult = await response.json();
      const updated = await query(
        `UPDATE bookings
         SET payment_prompt_status = 'sent', payment_provider_reference = $1
         WHERE id = $2 RETURNING payment_prompt_status`,
        [providerResult.reference || null, booking.id]
      );
      promptStatus = updated.rows[0].payment_prompt_status;
    } catch (error) {
      console.error("[experience payment prompt]", error);
      await query(
        "UPDATE bookings SET payment_prompt_status = 'failed' WHERE id = $1",
        [booking.id]
      );
      promptStatus = "failed";
    }
  }

  return res.status(201).json({
    booking,
    duplicate: false,
    payment: { amount_due_kes: amountDueKes, prompt_status: promptStatus },
  });
}

function validateBooking(body) {
  const errors = {};
  if (typeof body.propertyId !== "string" || !body.propertyId.trim()) errors.propertyId = "Choose a property";
  if (typeof body.name !== "string" || !body.name.trim()) errors.name = "Required";
  const hasEmail = typeof body.email === "string" && Boolean(body.email.trim());
  const hasPhone = typeof body.phone === "string" && Boolean(body.phone.trim());
  if (!hasEmail && !hasPhone) errors.contact = "Add an email or phone number";
  if (hasPhone) {
    const phoneValidation = validatePhoneNumber(body.phone);
    if (!phoneValidation.isValid) errors.phone = phoneValidation.error;
  }
  if (!validDate(body.checkIn)) errors.checkIn = "Choose a valid check-in date";
  if (!validDate(body.checkOut)) errors.checkOut = "Choose a valid check-out date";
  if (validDate(body.checkIn) && validDate(body.checkOut) && body.checkOut <= body.checkIn) {
    errors.checkOut = "Must be after check-in";
  }
  if (body.guests !== undefined && body.guests !== null &&
      (!Number.isInteger(body.guests) || body.guests < 1 || body.guests > 30)) {
    errors.guests = "Must be a positive number";
  }
  if (body.addPhotoshoot !== undefined && typeof body.addPhotoshoot !== "boolean") {
    errors.addPhotoshoot = "Choose whether to add a photoshoot";
  }
  if (body.add_photoshoot !== undefined && typeof body.add_photoshoot !== "boolean") {
    errors.addPhotoshoot = "Choose whether to add a photoshoot";
  }
  return errors;
}

// POST /api/bookings — public, submits a booking request
bookingsRouter.post("/", async (req, res) => {
  if (req.body?.itemType === "experience" || req.body?.experienceSlug) {
    try {
      return await createExperienceBooking(req, res);
    } catch (error) {
      console.error("[experience booking request]", error);
      return res.status(500).json({ error: "Could not place experience booking." });
    }
  }
  const body = req.body || {};
  const errors = validateBooking(body);
  if (Object.keys(errors).length > 0) {
    return res.status(400).json({ errors });
  }
  const { propertyId, name, email, phone, checkIn, checkOut, guests, message } = body;
  const addPhotoshoot = body.addPhotoshoot === true || body.add_photoshoot === true;
  const photoshootDate = body.photoshootDate || body.scheduledDate;
  const photoshootSlot = body.photoshootSlot || body.photoshoot_slot;
  const paymentOption = body.paymentOption || "full";
  const shareShootLocation = body.shareShootLocation === true;
  const hasLatitude = body.latitude !== undefined && body.latitude !== null;
  const hasLongitude = body.longitude !== undefined && body.longitude !== null;

  if (!["full", "deposit"].includes(paymentOption)) {
    return res.status(400).json({ error: "Choose full payment or a 50% deposit." });
  }
  if (shareShootLocation &&
      (!addPhotoshoot || !hasLatitude || !hasLongitude ||
        typeof body.latitude !== "number" || !Number.isFinite(body.latitude) ||
        body.latitude < -90 || body.latitude > 90 ||
        typeof body.longitude !== "number" || !Number.isFinite(body.longitude) ||
        body.longitude < -180 || body.longitude > 180)) {
    return res.status(400).json({
      error: "Valid browser location coordinates are required when sharing a photoshoot location.",
    });
  }
  if (!shareShootLocation && (hasLatitude || hasLongitude)) {
    return res.status(400).json({ error: "Location coordinates require explicit location sharing." });
  }
  try {
    const property = await query("SELECT id, price FROM properties WHERE id = $1", [propertyId]);
    if (property.rows.length === 0) {
      return res.status(400).json({ errors: { propertyId: "Unknown property" } });
    }
    const nights = (Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 86400000;
    let photoshootPackage = null;
    if (addPhotoshoot) {
      if (!validDate(photoshootDate) || photoshootDate < checkIn || photoshootDate >= checkOut ||
          typeof photoshootSlot !== "string" || !photoshootSlot.trim() || photoshootSlot.length > 60) {
        return res.status(400).json({
          error: "Choose a photoshoot date during your stay and a preferred time slot.",
        });
      }
      const packageResult = await query(
        `SELECT id, price_kes, time_slots FROM photography_packages
         WHERE slug = 'personal-coastal-photoshoot'
           AND audience = 'tourist' AND is_active = TRUE`
      );
      photoshootPackage = packageResult.rows[0];
      if (!photoshootPackage) {
        return res.status(503).json({ error: "The stay photoshoot add-on is temporarily unavailable." });
      }
      if (!photoshootPackage.time_slots.includes(photoshootSlot.trim())) {
        return res.status(400).json({ error: "Choose an available photoshoot time slot." });
      }
    }

    const photoshootFeeKes = photoshootPackage ? Math.round(Number(photoshootPackage.price_kes)) : 0;
    const totalKes = Number(property.rows[0].price) * nights + photoshootFeeKes;
    if (!Number.isSafeInteger(totalKes) || totalKes < 1 || totalKes > 2147483647) {
      return res.status(400).json({ error: "Could not calculate a valid booking total." });
    }
    if (totalKes <= 500 && paymentOption !== "full") {
      return res.status(400).json({ error: "Bookings of 500 KES or less require full payment." });
    }
    const amountDueKes = paymentOption === "deposit" ? Math.ceil(totalKes / 2) : totalKes;
    const phoneValidation = typeof phone === "string" && phone.trim()
      ? validatePhoneNumber(phone)
      : { isValid: true, normalizedPhone: null };
    if (!phoneValidation.isValid) {
      return res.status(400).json({ errors: { phone: phoneValidation.error } });
    }
    const result = await query(
      `INSERT INTO bookings
         (property_id, name, email, phone, check_in, check_out, guests, message,
          add_photoshoot, photography_package_id, photoshoot_slot, photoshoot_fee_kes,
          scheduled_date, guest_location_shared, latitude, longitude,
          payment_option, amount_due_kes, total_kes, gross_total)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12,
               $13, $14, $15, $16, $17, $18, $19, $19)
       RETURNING *`,
      [
        propertyId,
        name.trim(),
        email?.trim() || null,
        phoneValidation.normalizedPhone,
        checkIn,
        checkOut,
        guests || 1,
        typeof message === "string" ? message.trim() || null : null,
        addPhotoshoot,
        photoshootPackage?.id || null,
        addPhotoshoot ? photoshootSlot.trim() : null,
        photoshootFeeKes,
        addPhotoshoot ? photoshootDate : null,
        shareShootLocation,
        shareShootLocation ? body.latitude : null,
        shareShootLocation ? body.longitude : null,
        paymentOption,
        amountDueKes,
        totalKes,
      ]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to save booking request" });
  }
});

// GET /api/bookings — admin only, list all requests with property info + line items
bookingsRouter.get("/", requireAdmin, async (req, res) => {
  try {
    const result = await query(
      `SELECT b.*, p.name AS property_name, p.location,
        e.title AS experience_title, d.name AS experience_destination_name,
        pp.title AS photography_package_title,
        COALESCE((
          SELECT json_agg(row_to_json(bi)) FROM booking_items bi WHERE bi.booking_id = b.id
        ), '[]'::json) AS items
       FROM bookings b
       LEFT JOIN properties p ON p.id = b.property_id
       LEFT JOIN experiences e ON e.id = b.experience_id
       LEFT JOIN destinations d ON d.slug = e.destination_slug
       LEFT JOIN photography_packages pp ON pp.id = b.photography_package_id
       ORDER BY b.created_at DESC`
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load bookings" });
  }
});

// PATCH /api/bookings/:id — legacy admin status route, routed through the same conflict checks.
bookingsRouter.patch("/:id", requireAdmin, requireVerifiedAdmin, async (req, res) => {
  const { status, ...schedule } = req.body || {};
  const workflowStatus = status === "pending" ? "pending_review" : status;
  if (!["pending_review", "confirmed", "scheduled", "unavailable", "cancelled"].includes(workflowStatus)) {
    return res.status(400).json({ error: "Invalid status" });
  }
  try {
    const booking = await updateBookingWorkflow({
      bookingId: req.params.id,
      status: workflowStatus,
      ...schedule,
      adminId: req.admin.id,
    });
    res.json(booking);
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error("[booking status]", err);
    res.status(500).json({ error: "Failed to update booking" });
  }
});

// DELETE /api/bookings/:id — admin only
bookingsRouter.delete("/:id", requireAdmin, async (req, res) => {
  try {
    const result = await query(
      `DELETE FROM bookings b
       WHERE b.id = $1
         AND NOT EXISTS (SELECT 1 FROM booking_payments bp WHERE bp.booking_id = b.id)
       RETURNING b.id`,
      [req.params.id]
    );
    if (result.rows.length === 0) {
      const existing = await query("SELECT id FROM bookings WHERE id = $1", [req.params.id]);
      if (existing.rows.length === 0) return res.status(404).json({ error: "Not found" });
      return res.status(409).json({ error: "A booking with funds ledger entries cannot be deleted." });
    }
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to delete booking" });
  }
});
