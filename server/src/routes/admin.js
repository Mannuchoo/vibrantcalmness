import { Router } from "express";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import multer from "multer";
import nodemailer from "nodemailer";
import { query } from "../db.js";
import { requireAdmin } from "../adminAuth.js";
import { requireVerifiedAdmin } from "../verifiedAdmin.js";
import { recordBookingPayment, updateBookingWorkflow } from "../bookingWorkflow.js";
import { validatePhoneNumber } from "../../utils/phoneValidator.js";

export const adminRouter = Router();
adminRouter.use(requireAdmin);

const uploadsDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../uploads");
const imageExtensions = {
  "image/avif": ".avif",
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};
const imageUpload = multer({
  storage: multer.diskStorage({
    destination: uploadsDirectory,
    filename: (req, file, callback) => callback(null, `${randomUUID()}${imageExtensions[file.mimetype] || ".img"}`),
  }),
  limits: { fileSize: 20 * 1024 * 1024, files: 30 },
  fileFilter: (req, file, callback) => {
    if (!imageExtensions[file.mimetype]) {
      return callback(new Error("Only JPEG, PNG, WebP or AVIF images are supported."));
    }
    return callback(null, true);
  },
});

async function sendBookingApprovalEmail(emailDetails) {
  const { booking, activities, experience, photography, amountReceivedKes } = emailDetails;
  if (!booking?.email) {
    return { sent: false, message: "Booking approved, but the guest has no email address." };
  }

  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM;
  if (!host || !Number.isInteger(port) || port < 1 || port > 65535 || !user || !pass || !from) {
    return { sent: false, message: "Booking approved, but SMTP is not configured; confirmation email was not sent." };
  }

  const detailLines = [];
  if (booking.property_name) {
    detailLines.push(
      `House: ${booking.property_name}${booking.location ? `, ${booking.location}` : ""}`,
      `House number: ${booking.house_number || "Please contact the host for the house number."}`,
      `Wi-Fi password: ${booking.wifi_password || "Please contact the host for Wi-Fi details."}`,
      `Cleaner contact: ${booking.cleaner_contact || "Please contact the host for cleaning assistance."}`,
      `Private chef contact: ${booking.chef_contact || "Please contact the host to arrange a chef."}`,
      `Chef service: ${booking.chef_extra_cost_note || "Private chef service has an additional cost; confirm the price before service."}`,
      `Stay dates: ${booking.check_in || "Not set"} to ${booking.check_out || "Not set"}`,
    );
  }
  if (activities.length) {
    detailLines.push("Activity schedule:");
    for (const activity of activities) {
      const time = activity.time_from && activity.time_to
        ? `, ${activity.time_from}–${activity.time_to}`
        : "";
      detailLines.push(
        `- ${activity.activity_name}${activity.location ? ` (${activity.location})` : ""}: ${activity.date_from} to ${activity.date_to}${time}. Coordinator: ${activity.coordinator_contact}`
      );
    }
  }
  if (experience) {
    detailLines.push(
      `Experience: ${experience.experience_title}${experience.destination_name ? `, ${experience.destination_name}` : ""}`,
      `Booking success status: approved`,
      `Scheduled date: ${experience.scheduled_date}`,
      `Scheduled time slot: ${experience.time_slot}`,
      `Meeting point: ${experience.meeting_point}`,
      `Guide contact: ${experience.guide_contact}`,
      `What to bring: ${experience.what_to_bring || "Please contact the guide for preparation advice."}`,
    );
  }
  if (photography) {
    detailLines.push(
      `Photography package: ${photography.package_title || "Personal Coastal Photoshoot"}`,
      `Photography audience: ${photography.photography_audience || "traveller"}`,
      `Shoot date: ${photography.scheduled_date || "To be confirmed"}`,
      `Shoot time: ${photography.time_slot || "To be confirmed"}`,
      `Shoot meeting point / property location: ${photography.shoot_location || "To be confirmed with the photographer"}`,
      `Villa / listing details: ${photography.property_name || "Property shoot"}${photography.house_number ? `, ${photography.house_number}` : ""}`,
      `Unit size: ${photography.photography_unit_size || "Not specified"}`,
      `Photographer contact: +254748022271`,
    );
    if (photography.latitude && photography.longitude) {
      detailLines.push(`Shared shoot location coordinates: ${photography.latitude}, ${photography.longitude}`);
    }
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });
  try {
    await transporter.sendMail({
      from,
      to: booking.email,
      subject: "Your Vibrantcalmness booking is approved",
      text: [
        `Hello ${booking.guest_name},`,
        "",
        "Your booking has been approved.",
        "Booking success status: approved",
        `Booking reference: ${booking.booking_id}.`,
        `Confirmed meeting point: ${booking.meeting_point_note || experience?.meeting_point || photography?.shoot_location || "To be confirmed with your host."}`,
        `Funds received now: KES ${Number(amountReceivedKes).toLocaleString()}.`,
        `Booking total: KES ${Number(booking.total_kes).toLocaleString()}.`,
        ...detailLines,
        "",
        '“Gratitude is not only the greatest of virtues, but the parent of all the others.” — Cicero',
        "",
        "For assistance, contact +254748022271.",
        "We look forward to welcoming you.",
        "Vibrantcalmness",
      ].join("\n"),
    });
    return { sent: true, message: "Booking approved and confirmation email sent." };
  } finally {
    transporter.close();
  }
}

function validCoordinate(value, minimum, maximum) {
  if (value === null || value === undefined || value === "") return true;
  const coordinate = Number(value);
  return Number.isFinite(coordinate) && coordinate >= minimum && coordinate <= maximum;
}

function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

async function isValidImage(filePath, mimeType) {
  const handle = await fs.promises.open(filePath, "r");
  try {
    const header = Buffer.alloc(12);
    const { bytesRead } = await handle.read(header, 0, header.length, 0);
    if (mimeType === "image/jpeg") return bytesRead >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
    if (mimeType === "image/png") return bytesRead >= 8 && header.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    if (mimeType === "image/webp") return bytesRead >= 12 && header.toString("ascii", 0, 4) === "RIFF" && header.toString("ascii", 8, 12) === "WEBP";
    if (mimeType === "image/avif") {
      const brand = header.toString("ascii", 8, 12);
      return bytesRead >= 12 && header.toString("ascii", 4, 8) === "ftyp" && ["avif", "avis"].includes(brand);
    }
    return false;
  } finally {
    await handle.close();
  }
}

function removeUpload(filePath) {
  fs.unlink(filePath, (error) => {
    if (error && error.code !== "ENOENT") console.error("[admin media] Could not remove failed upload", error);
  });
}

adminRouter.get("/overview", async (req, res) => {
  try {
    const [bookings, orders, listings, commodities, vendors, bookingFunds] = await Promise.all([
      query("SELECT count(*)::int AS count FROM bookings"),
      query("SELECT count(*)::int AS count FROM orders"),
      query("SELECT (SELECT count(*) FROM properties) + (SELECT count(*) FROM tours) AS count"),
      query("SELECT count(*)::int AS count FROM commodities WHERE is_active = TRUE"),
      query("SELECT count(*)::int AS count FROM vendors"),
      query("SELECT COALESCE(SUM(amount_paid_kes), 0)::bigint AS total FROM bookings"),
    ]);
    res.json({
      bookings: bookings.rows[0].count,
      orders: orders.rows[0].count,
      listings: Number(listings.rows[0].count),
      commodities: commodities.rows[0].count,
      vendors: vendors.rows[0].count,
      countedBookingFundsKes: Number(bookingFunds.rows[0].total),
    });
  } catch (error) {
    console.error("[admin overview]", error);
    res.status(500).json({ error: "Could not load operations overview." });
  }
});

adminRouter.get("/orders", async (req, res) => {
  try {
    const [orders, bookings] = await Promise.all([
      query(
      `SELECT o.*, p.status AS payment_status, p.prompt_status,
              COALESCE(json_agg(json_build_object(
                'name', oi.commodity_name, 'quantity', oi.quantity, 'lineTotalKes', oi.line_total_kes
              )) FILTER (WHERE oi.id IS NOT NULL), '[]'::json) AS items
       FROM orders o LEFT JOIN payments p ON p.order_id = o.id
       LEFT JOIN order_items oi ON oi.order_id = o.id
       GROUP BY o.id, p.status, p.prompt_status ORDER BY o.created_at DESC LIMIT 100`
      ),
      query(
        `SELECT b.id, b.name, b.phone, b.email, b.status, b.gross_total,
                b.check_in, b.check_out, p.name AS property_name
         FROM bookings b LEFT JOIN properties p ON p.id = b.property_id
         ORDER BY b.created_at DESC LIMIT 100`
      ),
    ]);
    res.json({ orders: orders.rows, bookings: bookings.rows });
  } catch (error) {
    console.error("[admin orders]", error);
    res.status(500).json({ error: "Could not load orders." });
  }
});

adminRouter.get("/listings", async (req, res) => {
  try {
    const [properties, tours, commodities, vendors, activities] = await Promise.all([
      query("SELECT id, name, location, type, price, blurb, capacity, bedrooms, latitude, longitude, image_url, vendor_id, house_number, wifi_password, cleaner_contact, chef_contact, chef_extra_cost_note FROM properties ORDER BY name"),
      query("SELECT id, name, location, type, price, duration, activity, capacity, blurb, latitude, longitude, vendor_id FROM tours ORDER BY name"),
      query("SELECT id, name, category, description, price_kes, image_url, vendor_id, is_active FROM commodities ORDER BY name"),
      query("SELECT id, name FROM vendors ORDER BY name"),
      query("SELECT id, name, description, is_active FROM tour_activities ORDER BY name"),
    ]);
    res.json({
      properties: properties.rows,
      tours: tours.rows,
      commodities: commodities.rows,
      vendors: vendors.rows,
      activities: activities.rows,
    });
  } catch (error) {
    console.error("[admin listings]", error);
    res.status(500).json({ error: "Could not load listings." });
  }
});

adminRouter.get("/activities", async (req, res) => {
  try {
    const result = await query("SELECT id, name, description, is_active FROM tour_activities ORDER BY name");
    return res.json(result.rows);
  } catch (error) {
    console.error("[admin activities]", error);
    return res.status(500).json({ error: "Could not load activities." });
  }
});

adminRouter.post("/activities", requireVerifiedAdmin, async (req, res) => {
  const { name, description } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: "Activity name is required." });
  try {
    const result = await query(
      "INSERT INTO tour_activities (name, description) VALUES ($1, $2) RETURNING *",
      [name.trim(), description?.trim() || null]
    );
    return res.status(201).json(result.rows[0]);
  } catch (error) {
    if (error.code === "23505") return res.status(409).json({ error: "That activity already exists." });
    console.error("[admin create activity]", error);
    return res.status(500).json({ error: "Could not create activity." });
  }
});

adminRouter.patch("/activities/:id", requireVerifiedAdmin, async (req, res) => {
  const { name, description, isActive } = req.body;
  if (!name?.trim() || typeof isActive !== "boolean") {
    return res.status(400).json({ error: "Activity name and active status are required." });
  }
  try {
    const result = await query(
      `WITH previous AS MATERIALIZED (
         SELECT name FROM tour_activities WHERE id = $1
       ), updated AS (
         UPDATE tour_activities
         SET name = $2, description = $3, is_active = $4
         WHERE id = $1 RETURNING *
       ), retagged AS (
         UPDATE tours SET activity = (SELECT name FROM updated)
         WHERE activity = (SELECT name FROM previous) RETURNING id
       )
       SELECT updated.* FROM updated CROSS JOIN (SELECT count(*) FROM retagged) AS retag_count`,
      [req.params.id, name.trim(), description?.trim() || null, isActive]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: "Activity not found." });
    return res.json(result.rows[0]);
  } catch (error) {
    if (error.code === "23505") return res.status(409).json({ error: "That activity already exists." });
    console.error("[admin update activity]", error);
    return res.status(500).json({ error: "Could not update activity." });
  }
});

adminRouter.patch("/properties/:id", requireVerifiedAdmin, async (req, res) => {
  const {
    name, location, type, price, blurb, capacity, bedrooms, latitude, longitude,
    houseNumber, wifiPassword, cleanerContact, chefContact, chefExtraCostNote,
  } = req.body;
  const houseDetails = [houseNumber, wifiPassword, cleanerContact, chefContact, chefExtraCostNote];
  for (const contact of [cleanerContact, chefContact]) {
    if (contact == null || (typeof contact === "string" && !contact.trim())) continue;
    const phoneValidation = validatePhoneNumber(contact);
    if (!phoneValidation.isValid) return res.status(400).json({ error: phoneValidation.error });
  }
  if (!name?.trim() || !location?.trim() || !type?.trim() || !blurb?.trim() ||
      !Number.isInteger(price) || price < 1 ||
      (capacity !== null && capacity !== undefined && (!Number.isInteger(capacity) || capacity < 1)) ||
      (bedrooms !== null && bedrooms !== undefined && (!Number.isInteger(bedrooms) || bedrooms < 0)) ||
      houseDetails.some((value) => value != null && (typeof value !== "string" || value.trim().length > 500)) ||
      !validCoordinate(latitude, -90, 90) || !validCoordinate(longitude, -180, 180) ||
      ((latitude === null || latitude === undefined || latitude === "") !==
       (longitude === null || longitude === undefined || longitude === ""))) {
    return res.status(400).json({ error: "Provide valid house details and either both map coordinates or neither." });
  }
  try {
    const result = await query(
      `UPDATE properties
       SET name = $1, location = $2, type = $3, price = $4, blurb = $5,
           capacity = $6, bedrooms = $7, latitude = $8, longitude = $9,
           house_number = $10, wifi_password = $11, cleaner_contact = $12,
           chef_contact = $13, chef_extra_cost_note = $14
       WHERE id = $15 RETURNING *`,
      [
        name.trim(), location.trim(), type.trim(), price, blurb.trim(),
        capacity ?? null, bedrooms ?? null, latitude ?? null, longitude ?? null,
        ...houseDetails.map((value) => value?.trim() || null), req.params.id,
      ]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: "House not found." });
    return res.json(result.rows[0]);
  } catch (error) {
    console.error("[admin update property]", error);
    return res.status(500).json({ error: "Could not update house." });
  }
});

adminRouter.get("/bookings", async (req, res) => {
  const filter = typeof req.query.filter === "string" ? req.query.filter : "all";
  if (!["pending", "approved", "photoshoot", "all"].includes(filter)) {
    return res.status(400).json({ error: "Choose pending, approved, photoshoot or all." });
  }
  try {
    const [result, summaryResult] = await Promise.all([
      query(
        `SELECT b.*, p.name AS property_name, p.location,
        e.title AS experience_title,
        pp.title AS photography_package_title,
        ca.name AS confirmation_admin_name,
        COALESCE((
          SELECT json_agg(
            to_jsonb(bi) || jsonb_build_object(
              'item_name', COALESCE(h.name, t.name, e.title, pp.title),
              'item_location', COALESCE(h.location, t.location, d.name)
            )
            ORDER BY bi.date_from, bi.created_at
          )
          FROM booking_items bi
          LEFT JOIN properties h ON bi.item_type = 'property' AND h.id = bi.item_id
          LEFT JOIN tours t ON bi.item_type = 'tour' AND t.id = bi.item_id
          LEFT JOIN experiences e ON bi.item_type = 'experience' AND e.id::text = bi.item_id
          LEFT JOIN destinations d ON d.slug = e.destination_slug
          LEFT JOIN photography_packages pp ON bi.item_type = 'photography' AND pp.id::text = bi.item_id
          WHERE bi.booking_id = b.id
        ), '[]'::json) AS items,
        COALESCE((
          SELECT json_agg(json_build_object(
            'id', bp.id, 'booking_id', bp.booking_id, 'amount_kes', bp.amount_kes,
            'payment_kind', bp.payment_kind, 'method', bp.method, 'reference', bp.reference,
            'notes', bp.notes, 'created_at', bp.created_at,
            'created_by_admin_name', pa.name
          ) ORDER BY bp.created_at DESC)
          FROM booking_payments bp
          LEFT JOIN admins pa ON pa.id = bp.created_by_admin_id
          WHERE bp.booking_id = b.id
        ), '[]'::json) AS payments
       FROM bookings b
       LEFT JOIN properties p ON p.id = b.property_id
       LEFT JOIN experiences e ON e.id = b.experience_id
       LEFT JOIN photography_packages pp ON pp.id = b.photography_package_id
       LEFT JOIN admins ca ON ca.id = b.confirmation_admin_id
       WHERE $1 = 'all'
          OR ($1 = 'pending' AND b.admin_status = 'pending')
          OR ($1 = 'approved' AND b.admin_status = 'approved')
          OR ($1 = 'photoshoot' AND (
            b.add_photoshoot = TRUE OR b.item_type = 'photography'
            OR b.photography_package_id IS NOT NULL OR EXISTS (
              SELECT 1 FROM booking_items bi
              WHERE bi.booking_id = b.id AND bi.item_type = 'photography'
            )
          ))
         ORDER BY b.created_at DESC LIMIT 200`,
        [filter]
      ),
      query(
        `SELECT
           count(*) FILTER (WHERE admin_status = 'pending')::int AS pending_count,
           count(*) FILTER (WHERE admin_status = 'approved')::int AS approved_count,
           count(*) FILTER (
             WHERE add_photoshoot = TRUE OR item_type = 'photography'
               OR photography_package_id IS NOT NULL OR EXISTS (
                 SELECT 1 FROM booking_items bi
                 WHERE bi.booking_id = bookings.id AND bi.item_type = 'photography'
               )
           )::int AS photoshoot_count,
           COALESCE(sum(amount_paid_kes) FILTER (WHERE funds_counted = TRUE), 0)::numeric
             AS counted_funds_kes
         FROM bookings`
      ),
    ]);
    return res.json({ bookings: result.rows, summary: summaryResult.rows[0] });
  } catch (error) {
    console.error("[admin bookings]", error);
    return res.status(500).json({ error: "Could not load bookings." });
  }
});

adminRouter.patch("/bookings/:id/approve", requireVerifiedAdmin, async (req, res) => {
  const { amountKes, method, reference, notes, items, checkIn, checkOut, checkInTime, checkOutTime, meeting_point_note } = req.body || {};
  const validTime = (value) => value === undefined || value === null || value === "" ||
    (typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(value));

  if (items !== undefined && (!Array.isArray(items) || items.some((item) =>
    !item || typeof item.id !== "string" || !validDate(item.dateFrom) || !validDate(item.dateTo) ||
    item.dateTo <= item.dateFrom || !validTime(item.timeFrom) || !validTime(item.timeTo) ||
    ((item.timeFrom || item.timeTo) &&
      (!item.timeFrom || !item.timeTo || item.timeTo <= item.timeFrom))))) {
    return res.status(400).json({ error: "Provide valid dates and optional start/end times for each activity." });
  }
  if ((checkIn || checkOut) &&
      (!validDate(checkIn) || !validDate(checkOut) || checkOut <= checkIn)) {
    return res.status(400).json({ error: "Provide a valid check-in and check-out date range." });
  }
  if (!validTime(checkInTime) || !validTime(checkOutTime) ||
      ((checkInTime || checkOutTime) &&
        (!checkInTime || !checkOutTime || checkOutTime <= checkInTime))) {
    return res.status(400).json({ error: "Provide both check-in and check-out times, or neither." });
  }
  if (meeting_point_note !== undefined &&
      (typeof meeting_point_note !== "string" || meeting_point_note.trim().length > 500)) {
    return res.status(400).json({ error: "Meeting point note must be 500 characters or fewer." });
  }

  let approval;
  try {
    approval = await updateBookingWorkflow({
      bookingId: req.params.id,
      status: "approved",
      items,
      checkIn,
      checkOut,
      checkInTime,
      checkOutTime,
      adminId: req.admin.id,
      approvalPayment: { amountKes, method, reference, notes },
      meetingPointNote: meeting_point_note,
    });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    console.error("[admin booking approval]", error);
    return res.status(500).json({ error: "Could not approve booking request." });
  }

  let emailResult;
  try {
    emailResult = await sendBookingApprovalEmail(approval.emailDetails);
  } catch (error) {
    console.error("[booking approval email]", error);
    emailResult = {
      sent: false,
      message: "Booking approved and funds counted, but confirmation email delivery failed.",
    };
  }

  return res.json({
    booking: approval.booking,
    emailSent: emailResult.sent,
    emailMessage: emailResult.message,
  });
});

adminRouter.patch("/bookings/:id/status", requireVerifiedAdmin, async (req, res) => {
  const { status, items, checkIn, checkOut, checkInTime, checkOutTime } = req.body || {};
  const validStatuses = ["pending_review", "approved", "confirmed", "scheduled", "unavailable", "cancelled"];
  const validTime = (value) => value === undefined || value === null || value === "" ||
    (typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(value));

  if (!validStatuses.includes(status)) {
    return res.status(400).json({ error: "Choose a valid booking workflow status." });
  }
  if (items !== undefined && (!Array.isArray(items) || items.some((item) =>
    !item || typeof item.id !== "string" || !validDate(item.dateFrom) || !validDate(item.dateTo) ||
    item.dateTo <= item.dateFrom || !validTime(item.timeFrom) || !validTime(item.timeTo) ||
    ((item.timeFrom || item.timeTo) &&
      (!item.timeFrom || !item.timeTo || item.timeTo <= item.timeFrom))))) {
    return res.status(400).json({ error: "Provide valid dates and optional start/end times for each activity." });
  }
  if ((checkIn || checkOut) &&
      (!validDate(checkIn) || !validDate(checkOut) || checkOut <= checkIn)) {
    return res.status(400).json({ error: "Provide a valid check-in and check-out date range." });
  }
  if (!validTime(checkInTime) || !validTime(checkOutTime) ||
      ((checkInTime || checkOutTime) &&
        (!checkInTime || !checkOutTime || checkOutTime <= checkInTime))) {
    return res.status(400).json({ error: "Provide both check-in and check-out times, or neither." });
  }

  try {
    const booking = await updateBookingWorkflow({
      bookingId: req.params.id,
      status,
      items,
      checkIn,
      checkOut,
      checkInTime,
      checkOutTime,
      adminId: req.admin.id,
    });
    return res.json(booking);
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    console.error("[admin booking workflow]", error);
    return res.status(500).json({ error: "Could not update booking request." });
  }
});

adminRouter.post("/bookings/:id/payments", requireVerifiedAdmin, async (req, res) => {
  const { amountKes, paymentKind, method, reference, notes } = req.body || {};
  if (!Number.isSafeInteger(amountKes) || amountKes < 1 || amountKes > 2147483647 ||
      !["deposit", "full", "balance", "refund"].includes(paymentKind) ||
      typeof method !== "string" || !method.trim() || method.trim().length > 40 ||
      (reference != null && (typeof reference !== "string" || reference.trim().length > 120)) ||
      (notes != null && (typeof notes !== "string" || notes.trim().length > 1000))) {
    return res.status(400).json({
      error: "Provide a positive whole-shilling amount, payment kind, method, and valid optional reference or notes.",
    });
  }

  try {
    const booking = await recordBookingPayment({
      bookingId: req.params.id,
      amountKes,
      paymentKind,
      method: method.trim(),
      reference: reference?.trim(),
      notes: notes?.trim(),
      adminId: req.admin.id,
    });
    return res.status(201).json(booking);
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    console.error("[admin booking payment]", error);
    return res.status(500).json({ error: "Could not record booking payment." });
  }
});

adminRouter.post("/bookings", requireVerifiedAdmin, async (req, res) => {
  const { propertyId, name, email, phone, checkIn, checkOut, guests = 1, message } = req.body;
  let normalizedPhone = null;
  if (phone !== undefined && phone !== null &&
      !(typeof phone === "string" && !phone.trim())) {
    const phoneValidation = validatePhoneNumber(phone);
    if (!phoneValidation.isValid) return res.status(400).json({ error: phoneValidation.error });
    normalizedPhone = phoneValidation.normalizedPhone;
  }
  const hasEmail = typeof email === "string" && Boolean(email.trim());
  const hasPhone = typeof phone === "string" && Boolean(phone.trim());
  if (!propertyId || !name?.trim() || (!hasEmail && !hasPhone) ||
      !validDate(checkIn) || !validDate(checkOut) || checkOut <= checkIn ||
      !Number.isInteger(guests) || guests < 1 || guests > 30) {
    return res.status(400).json({ error: "Choose a house, guest name, email or phone, valid dates and 1–30 guests." });
  }
  try {
    const property = await query("SELECT id, price FROM properties WHERE id = $1", [propertyId]);
    if (property.rows.length === 0) return res.status(400).json({ error: "Selected house was not found." });
    const nights = (Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 86400000;
    const totalKes = Number(property.rows[0].price) * nights;
    if (!Number.isSafeInteger(totalKes) || totalKes < 0 || totalKes > 2147483647) {
      return res.status(400).json({ error: "Could not calculate a valid booking total." });
    }
    const result = await query(
      `INSERT INTO bookings
         (property_id, name, email, phone, check_in, check_out, guests, message, total_kes, gross_total)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9) RETURNING *`,
      [
        propertyId, name.trim(), email?.trim() || null, normalizedPhone,
        checkIn, checkOut, guests, message?.trim() || null, totalKes,
      ]
    );
    return res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error("[admin create booking]", error);
    return res.status(500).json({ error: "Could not create booking." });
  }
});

adminRouter.get("/media", async (req, res) => {
  try {
    const result = await query(
      `SELECT id, item_type, item_id, url, alt, sort_order, created_at
       FROM media ORDER BY created_at DESC LIMIT 200`
    );
    return res.json(result.rows);
  } catch (error) {
    console.error("[admin media]", error);
    return res.status(500).json({ error: "Could not load listing photos." });
  }
});

adminRouter.post("/media/upload", requireVerifiedAdmin, (req, res, next) => {
  fs.mkdir(uploadsDirectory, { recursive: true }, (error) => {
    if (error) return next(error);
    return imageUpload.array("files", 30)(req, res, (uploadError) => {
      if (uploadError) {
        if (uploadError instanceof multer.MulterError && uploadError.code === "LIMIT_FILE_SIZE") {
          return res.status(413).json({ error: "Each image must be 20 MB or smaller." });
        }
        if (uploadError instanceof multer.MulterError &&
            ["LIMIT_FILE_COUNT", "LIMIT_UNEXPECTED_FILE"].includes(uploadError.code)) {
          return res.status(400).json({ error: "Upload no more than 30 images at a time." });
        }
        return res.status(400).json({ error: uploadError.message || "Could not process image upload." });
      }
      return next();
    });
  });
}, async (req, res) => {
  const { itemType, itemId, alt } = req.body;
  const files = req.files || [];
  if (files.length === 0) return res.status(400).json({ error: "Choose at least one JPEG, PNG, WebP or AVIF image." });
  if (!["property", "tour", "photography"].includes(itemType) || !itemId?.trim()) {
    files.forEach((file) => removeUpload(file.path));
    return res.status(400).json({ error: "Choose a photo destination before uploading images." });
  }
  if (itemType === "photography" && itemId !== "airbnb-portfolio") {
    files.forEach((file) => removeUpload(file.path));
    return res.status(400).json({ error: "Choose the Airbnb photography portfolio destination." });
  }
  try {
    const validImages = await Promise.all(files.map((file) => isValidImage(file.path, file.mimetype)));
    if (validImages.some((isValid) => !isValid)) {
      files.forEach((file) => removeUpload(file.path));
      return res.status(400).json({ error: "One or more uploaded files are not valid supported images." });
    }
    if (itemType !== "photography") {
      const table = itemType === "property" ? "properties" : "tours";
      const listing = await query(`SELECT id FROM ${table} WHERE id = $1`, [itemId]);
      if (listing.rows.length === 0) {
        files.forEach((file) => removeUpload(file.path));
        return res.status(404).json({ error: "Selected listing was not found." });
      }
    }
    const maxOrder = await query(
      "SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM media WHERE item_type = $1 AND item_id = $2",
      [itemType, itemId]
    );
    const values = [];
    const rows = files.map((file, index) => {
      const start = values.length;
      values.push(itemType, String(itemId), `/uploads/${file.filename}`, alt?.trim() || null,
        Number(maxOrder.rows[0].max_order) + index + 1);
      return `($${start + 1}, $${start + 2}, $${start + 3}, $${start + 4}, $${start + 5})`;
    });
    const result = await query(
      `INSERT INTO media (item_type, item_id, url, alt, sort_order)
       VALUES ${rows.join(", ")} RETURNING *`,
      values
    );
    return res.status(201).json(result.rows);
  } catch (error) {
    files.forEach((file) => removeUpload(file.path));
    console.error("[admin media upload]", error);
    return res.status(500).json({ error: "Could not save uploaded image." });
  }
});

adminRouter.delete("/media/:id", requireVerifiedAdmin, async (req, res) => {
  try {
    const result = await query("DELETE FROM media WHERE id = $1 RETURNING url", [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: "Photo not found." });
    const url = result.rows[0].url;
    if (url.startsWith("/uploads/")) {
      const filePath = path.join(uploadsDirectory, path.basename(url));
      fs.unlink(filePath, (error) => {
        if (error && error.code !== "ENOENT") console.error("[admin media] Could not remove image file", error);
      });
    }
    return res.json({ deleted: req.params.id });
  } catch (error) {
    console.error("[admin delete media]", error);
    return res.status(500).json({ error: "Could not remove photo." });
  }
});

adminRouter.post("/commodities", requireVerifiedAdmin, async (req, res) => {
  const { name, category, description, priceKes, imageUrl } = req.body;
  if (!name?.trim() || !category?.trim() || !description?.trim() ||
      !Number.isInteger(priceKes) || priceKes < 1) {
    return res.status(400).json({ error: "name, category, description and positive integer priceKes are required." });
  }
  try {
    const result = await query(
      `INSERT INTO commodities (name, category, description, price_kes, image_url)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [name.trim(), category.trim(), description.trim(), priceKes, imageUrl || null]
    );
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error("[admin commodity]", error);
    res.status(500).json({ error: "Could not create commodity." });
  }
});

adminRouter.patch("/commodities/:id", requireVerifiedAdmin, async (req, res) => {
  const { name, category, description, priceKes, imageUrl, isActive } = req.body;
  if (!name?.trim() || !category?.trim() || !description?.trim() ||
      !Number.isInteger(priceKes) || priceKes < 1 || typeof isActive !== "boolean") {
    return res.status(400).json({ error: "Provide valid item details, price and active status." });
  }
  try {
    const result = await query(
      `UPDATE commodities
       SET name = $1, category = $2, description = $3, price_kes = $4, image_url = $5, is_active = $6
       WHERE id = $7 RETURNING *`,
      [name.trim(), category.trim(), description.trim(), priceKes, imageUrl?.trim() || null, isActive, req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: "Marketplace item not found." });
    return res.json(result.rows[0]);
  } catch (error) {
    console.error("[admin update commodity]", error);
    return res.status(500).json({ error: "Could not update marketplace item." });
  }
});

adminRouter.delete("/commodities/:id", requireVerifiedAdmin, async (req, res) => {
  try {
    const result = await query("DELETE FROM commodities WHERE id = $1 RETURNING id", [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: "Marketplace item not found." });
    return res.json({ deleted: result.rows[0].id });
  } catch (error) {
    if (error.code === "23503") {
      return res.status(409).json({ error: "This item is referenced by an order and cannot be deleted." });
    }
    console.error("[admin delete commodity]", error);
    return res.status(500).json({ error: "Could not delete marketplace item." });
  }
});

adminRouter.post("/listings", requireVerifiedAdmin, async (req, res) => {
  const {
    itemType, id, name, location, type, price, blurb, vendorId, capacity, bedrooms,
    latitude, longitude, activity, duration, houseNumber, wifiPassword, cleanerContact,
    chefContact, chefExtraCostNote,
  } = req.body;
  const houseDetails = [houseNumber, wifiPassword, cleanerContact, chefContact, chefExtraCostNote];
  if (itemType === "property") {
    for (const contact of [cleanerContact, chefContact]) {
      if (contact == null || (typeof contact === "string" && !contact.trim())) continue;
      const phoneValidation = validatePhoneNumber(contact);
      if (!phoneValidation.isValid) return res.status(400).json({ error: phoneValidation.error });
    }
  }
  if (!["property", "tour"].includes(itemType) || !id?.trim() || !name?.trim() ||
      !location?.trim() || !type?.trim() || !Number.isInteger(price) || price < 1 || !blurb?.trim() ||
      (itemType === "tour" && (!vendorId || !activity?.trim())) ||
      (capacity !== null && capacity !== undefined && (!Number.isInteger(capacity) || capacity < 1)) ||
      (bedrooms !== null && bedrooms !== undefined && (!Number.isInteger(bedrooms) || bedrooms < 0)) ||
      (itemType === "property" && houseDetails.some((value) =>
        value != null && (typeof value !== "string" || value.trim().length > 500))) ||
      !validCoordinate(latitude, -90, 90) || !validCoordinate(longitude, -180, 180) ||
      ((latitude === null || latitude === undefined || latitude === "") !==
       (longitude === null || longitude === undefined || longitude === ""))) {
    return res.status(400).json({ error: "Valid listing details and itemType are required." });
  }
  try {
    if (itemType === "tour") {
      const selectedActivity = await query(
        "SELECT id FROM tour_activities WHERE name = $1 AND is_active = TRUE",
        [activity.trim()]
      );
      if (selectedActivity.rows.length === 0) {
        return res.status(400).json({ error: "Choose an active activity category." });
      }
    }
    const result = itemType === "property"
      ? await query(
          `INSERT INTO properties
             (id, name, location, type, price, blurb, capacity, bedrooms, latitude, longitude,
              house_number, wifi_password, cleaner_contact, chef_contact, chef_extra_cost_note)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15) RETURNING *`,
          [
            id.trim(), name.trim(), location.trim(), type.trim(), price, blurb.trim(),
            capacity ?? null, bedrooms ?? null, latitude ?? null, longitude ?? null,
            ...houseDetails.map((value) => value?.trim() || null),
          ]
        )
      : await query(
          `INSERT INTO tours
             (id, vendor_id, name, location, type, price, blurb, duration, activity, capacity, latitude, longitude)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING *`,
          [
            id.trim(), vendorId, name.trim(), location.trim(), type.trim(), price, blurb.trim(),
            duration?.trim() || null, activity.trim(), capacity ?? null, latitude ?? null, longitude ?? null,
          ]
        );
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error("[admin listing]", error);
    res.status(500).json({ error: "Could not create listing." });
  }
});

adminRouter.patch("/tours/:id", requireVerifiedAdmin, async (req, res) => {
  const {
    name, location, type, price, blurb, vendorId, duration, activity, capacity, latitude, longitude,
  } = req.body;
  if (!name?.trim() || !location?.trim() || !type?.trim() || !blurb?.trim() || !vendorId ||
      !activity?.trim() || !Number.isInteger(price) || price < 1 ||
      (capacity !== null && capacity !== undefined && (!Number.isInteger(capacity) || capacity < 1)) ||
      !validCoordinate(latitude, -90, 90) || !validCoordinate(longitude, -180, 180) ||
      ((latitude === null || latitude === undefined || latitude === "") !==
       (longitude === null || longitude === undefined || longitude === ""))) {
    return res.status(400).json({ error: "Provide valid tour details and either both map coordinates or neither." });
  }
  try {
    const selectedActivity = await query(
      "SELECT id FROM tour_activities WHERE name = $1 AND is_active = TRUE",
      [activity.trim()]
    );
    if (selectedActivity.rows.length === 0) {
      return res.status(400).json({ error: "Choose an active activity category." });
    }
    const result = await query(
      `UPDATE tours
       SET name = $1, location = $2, type = $3, price = $4, blurb = $5, vendor_id = $6,
           duration = $7, activity = $8, capacity = $9, latitude = $10, longitude = $11
       WHERE id = $12 RETURNING *`,
      [
        name.trim(), location.trim(), type.trim(), price, blurb.trim(), vendorId,
        duration?.trim() || null, activity.trim(), capacity ?? null, latitude ?? null, longitude ?? null,
        req.params.id,
      ]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: "Tour not found." });
    return res.json(result.rows[0]);
  } catch (error) {
    console.error("[admin update tour]", error);
    return res.status(500).json({ error: "Could not update tour." });
  }
});

adminRouter.get("/availability", async (req, res) => {
  try {
    const [availability, locks] = await Promise.all([
      query("SELECT * FROM availability_blocks ORDER BY start_date DESC LIMIT 100"),
      query("SELECT * FROM inventory_locks WHERE expires_at > now() ORDER BY expires_at LIMIT 100"),
    ]);
    res.json({ availability: availability.rows, locks: locks.rows });
  } catch (error) {
    console.error("[admin availability]", error);
    res.status(500).json({ error: "Could not load availability blocks." });
  }
});

adminRouter.get("/payouts", async (req, res) => {
  try {
    const [payouts, media, bookingFunds] = await Promise.all([
      query(
      `SELECT v.name, COALESCE(SUM(e.gross_amount), 0) AS gross,
              COALESCE(SUM(e.commission_amount), 0) AS commission,
              COALESCE(SUM(e.net_amount), 0) AS net
       FROM vendors v LEFT JOIN vendor_earnings e ON e.vendor_id = v.id
       GROUP BY v.id ORDER BY v.name`
      ),
      query("SELECT id, item_type, item_id, url, alt, created_at FROM media ORDER BY created_at DESC LIMIT 100"),
      query("SELECT COALESCE(SUM(amount_paid_kes), 0)::bigint AS total FROM bookings"),
    ]);
    res.json({
      payouts: payouts.rows,
      media: media.rows,
      countedBookingFundsKes: Number(bookingFunds.rows[0].total),
    });
  } catch (error) {
    console.error("[admin payouts]", error);
    res.status(500).json({ error: "Could not load payout summaries." });
  }
});
