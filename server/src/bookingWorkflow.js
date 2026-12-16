import { pool } from "./db.js";

const activeStatuses = ["approved", "confirmed", "scheduled"];

function workflowError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function validInterval(startDate, endDate) {
  return isValidDate(startDate) && isValidDate(endDate) && endDate > startDate;
}

function bookingDetailQuery() {
  return `SELECT b.*, p.name AS property_name, p.location,
      e.title AS experience_title, e.destination_slug AS experience_destination_slug,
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
    WHERE b.id = $1`;
}

async function assertNoOverlap(client, bookingId, item) {
  const block = await client.query(
    `SELECT id FROM availability_blocks
     WHERE item_type = $1 AND item_id = $2
       AND start_date < $4::date AND end_date > $3::date
     LIMIT 1`,
    [item.item_type, item.item_id, item.date_from, item.date_to]
  );
  if (block.rows.length) {
    throw workflowError(409, `The selected dates overlap an availability block for ${item.item_id}.`);
  }

  const itemConflict = await client.query(
    `SELECT b.id FROM booking_items bi
     JOIN bookings b ON b.id = bi.booking_id
     WHERE bi.item_type = $1 AND bi.item_id = $2 AND b.id <> $5
       AND b.status = ANY($6::text[])
       AND bi.date_from < $4::date AND bi.date_to > $3::date
       AND (
         $1 = 'property'
         OR bi.time_from IS NULL OR bi.time_to IS NULL
         OR $7::time IS NULL OR $8::time IS NULL
         OR bi.date_from <> $3::date OR bi.date_to <> $4::date
         OR (bi.time_from < $8::time AND $7::time < bi.time_to)
       )
     LIMIT 1`,
    [item.item_type, item.item_id, item.date_from, item.date_to, bookingId, activeStatuses,
      item.time_from, item.time_to]
  );
  if (itemConflict.rows.length) {
    throw workflowError(409, `The selected dates overlap another confirmed booking for ${item.item_id}.`);
  }

  if (item.item_type === "property") {
    const legacyConflict = await client.query(
      `SELECT b.id FROM bookings b
       WHERE b.property_id = $1 AND b.id <> $4
         AND b.status = ANY($5::text[])
         AND b.check_in IS NOT NULL AND b.check_out IS NOT NULL
         AND b.check_in < $3::date AND b.check_out > $2::date
         AND NOT EXISTS (
           SELECT 1 FROM booking_items bi
           WHERE bi.booking_id = b.id AND bi.item_type = 'property' AND bi.item_id = $1
         )
       LIMIT 1`,
      [item.item_id, item.date_from, item.date_to, bookingId, activeStatuses]
    );
    if (legacyConflict.rows.length) {
      throw workflowError(409, `The selected dates overlap another confirmed booking for ${item.item_id}.`);
    }
  }
}

export async function updateBookingWorkflow({
  bookingId,
  status,
  items,
  checkIn,
  checkOut,
  checkInTime,
  checkOutTime,
  adminId,
  approvalPayment,
  meetingPointNote,
}) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const bookingResult = await client.query(
      "SELECT * FROM bookings WHERE id = $1 FOR UPDATE",
      [bookingId]
    );
    const booking = bookingResult.rows[0];
    if (!booking) throw workflowError(404, "Booking request not found.");
    if (booking.item_type === "experience" && booking.status === "pending_review" &&
        ["confirmed", "scheduled"].includes(status)) {
      throw workflowError(409, "Approve the experience booking and record received funds before confirming or scheduling it.");
    }
    const newApproval = status === "approved" && booking.status === "pending_review" && approvalPayment;
    const approvedScheduleUpdate = status === "approved" && booking.status === "approved" && approvalPayment === undefined;
    if (status === "approved") {
      if (!newApproval && !approvedScheduleUpdate) {
        throw workflowError(409, "Only pending booking requests can be approved.");
      }
      if (newApproval && (!Number.isSafeInteger(approvalPayment.amountKes) ||
          approvalPayment.amountKes < 1 || approvalPayment.amountKes > 2147483647 ||
          typeof approvalPayment.method !== "string" || !approvalPayment.method.trim() ||
          approvalPayment.method.trim().length > 40 ||
          (approvalPayment.reference != null &&
            (typeof approvalPayment.reference !== "string" || approvalPayment.reference.trim().length > 120)) ||
          (approvalPayment.notes != null &&
            (typeof approvalPayment.notes !== "string" || approvalPayment.notes.trim().length > 1000)))) {
        throw workflowError(400, "Enter a valid positive whole-shilling amount received and payment method.");
      }
      const remaining = Number(booking.total_kes || 0) - Number(booking.amount_paid_kes || 0);
      if (newApproval && approvalPayment.amountKes > remaining) {
        throw workflowError(400, "The amount received cannot exceed the remaining booking balance.");
      }
      if (newApproval && booking.payment_option && booking.amount_due_kes !== null &&
          approvalPayment.amountKes !== Number(booking.amount_due_kes)) {
        throw workflowError(400, "Confirm receipt of the selected full-payment or deposit amount before approving this booking.");
      }
    }

    const existingItems = await client.query(
      "SELECT * FROM booking_items WHERE booking_id = $1 ORDER BY created_at, id FOR UPDATE",
      [bookingId]
    );
    let updatedItems = existingItems.rows;
    if (Array.isArray(items)) {
      if (items.length !== existingItems.rows.length) {
        throw workflowError(400, "Provide dates for each booking activity.");
      }
      const byId = new Map(items.map((item) => [item.id, item]));
      if (byId.size !== items.length || existingItems.rows.some((item) => !byId.has(item.id))) {
        throw workflowError(400, "The submitted activity schedule does not match this booking.");
      }
      updatedItems = existingItems.rows.map((item) => {
        const update = byId.get(item.id);
        const dateFrom = update.dateFrom ?? item.date_from;
        const dateTo = update.dateTo ?? item.date_to;
        const timeFrom = update.timeFrom === undefined ? item.time_from : update.timeFrom || null;
        const timeTo = update.timeTo === undefined ? item.time_to : update.timeTo || null;
        if (!validInterval(dateFrom, dateTo) ||
            ((timeFrom === null) !== (timeTo === null)) ||
            (timeFrom && timeTo && timeTo <= timeFrom)) {
          throw workflowError(400, "Each activity needs a valid date range and both times or neither.");
        }
        return { ...item, date_from: dateFrom, date_to: dateTo, time_from: timeFrom, time_to: timeTo };
      });
    } else if (items !== undefined) {
      throw workflowError(400, "Activity schedules must be provided as a list.");
    }

    const legacyCheckIn = checkIn === undefined ? booking.check_in : checkIn || null;
    const legacyCheckOut = checkOut === undefined ? booking.check_out : checkOut || null;
    const legacyCheckInTime = checkInTime === undefined ? booking.check_in_time : checkInTime || null;
    const legacyCheckOutTime = checkOutTime === undefined ? booking.check_out_time : checkOutTime || null;
    if ((legacyCheckIn || legacyCheckOut) &&
        (!validInterval(legacyCheckIn, legacyCheckOut) ||
         ((legacyCheckInTime === null) !== (legacyCheckOutTime === null)) ||
         (legacyCheckInTime && legacyCheckOutTime && legacyCheckOutTime <= legacyCheckInTime))) {
      throw workflowError(400, "Provide a valid check-in/check-out range and both times or neither.");
    }

    const scheduledResources = updatedItems.map((item) => ({
      item_type: item.item_type,
      item_id: item.item_id,
      date_from: item.date_from,
      date_to: item.date_to,
      time_from: item.time_from,
      time_to: item.time_to,
    }));
    if (scheduledResources.length === 0 && booking.property_id && legacyCheckIn && legacyCheckOut) {
      scheduledResources.push({
        item_type: "property",
        item_id: booking.property_id,
        date_from: legacyCheckIn,
        date_to: legacyCheckOut,
        time_from: legacyCheckInTime,
        time_to: legacyCheckOutTime,
      });
    }

    if (activeStatuses.includes(status)) {
      if (booking.item_type === "photography") {
        if (!booking.photography_package_id || !booking.scheduled_date || !booking.time_slot) {
          throw workflowError(400, "The photography booking is missing its date, time slot or package.");
        }
        const photographyResult = await client.query(
          `SELECT time_slots FROM photography_packages
           WHERE id = $1 AND is_active = TRUE FOR SHARE`,
          [booking.photography_package_id]
        );
        if (!photographyResult.rows[0]?.time_slots.includes(booking.time_slot)) {
          throw workflowError(409, "The booked photography package or time slot is no longer available.");
        }
      } else if (booking.item_type === "experience") {
        if (!booking.experience_id || !booking.scheduled_date || !booking.time_slot ||
            !Number.isInteger(Number(booking.guest_count)) || Number(booking.guest_count) < 1) {
          throw workflowError(400, "The experience booking is missing its date, time slot or guest count.");
        }
        const resourceKey = `${booking.experience_id}:${String(booking.scheduled_date).slice(0, 10)}:${booking.time_slot}`;
        await client.query(
          "SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))",
          ["experience", resourceKey]
        );
        const experienceResult = await client.query(
          "SELECT max_guests, time_slots FROM experiences WHERE id = $1 FOR SHARE",
          [booking.experience_id]
        );
        const experience = experienceResult.rows[0];
        if (!experience || !experience.time_slots.includes(booking.time_slot)) {
          throw workflowError(409, "The booked experience or time slot is no longer available.");
        }
        const capacityResult = await client.query(
          `SELECT COALESCE(SUM(guest_count), 0)::int AS reserved
           FROM bookings
           WHERE experience_id = $1 AND item_type = 'experience' AND id <> $2
             AND scheduled_date = $3::date AND time_slot = $4
             AND status = ANY($5::text[])`,
          [booking.experience_id, bookingId, booking.scheduled_date, booking.time_slot,
            ["pending_review", ...activeStatuses]]
        );
        if (capacityResult.rows[0].reserved + Number(booking.guest_count) > experience.max_guests) {
          throw workflowError(409, "This experience time slot no longer has enough capacity for the booking.");
        }
      } else {
        if (scheduledResources.length === 0 ||
            scheduledResources.some((item) => !validInterval(String(item.date_from).slice(0, 10), String(item.date_to).slice(0, 10)))) {
          throw workflowError(400, "Add valid dates before confirming or scheduling this request.");
        }
        const resourceKeys = [...new Set(scheduledResources.map((item) => `${item.item_type}:${item.item_id}`))].sort();
        for (const resourceKey of resourceKeys) {
          const separator = resourceKey.indexOf(":");
          await client.query(
            "SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))",
            [resourceKey.slice(0, separator), resourceKey.slice(separator + 1)]
          );
        }
        for (const item of scheduledResources) {
          await assertNoOverlap(client, bookingId, item);
        }
      }
    }

    if (Array.isArray(items) && existingItems.rows.length > 0) {
      for (const item of updatedItems) {
        await client.query(
          `UPDATE booking_items
           SET date_from = $1, date_to = $2, time_from = $3, time_to = $4
           WHERE id = $5 AND booking_id = $6`,
          [item.date_from, item.date_to, item.time_from, item.time_to, item.id, bookingId]
        );
      }
      const primaryProperty = updatedItems.find((item) => item.item_type === "property");
      if (primaryProperty) {
        await client.query(
          `UPDATE bookings
           SET check_in = $1, check_out = $2, check_in_time = $3, check_out_time = $4
           WHERE id = $5`,
          [primaryProperty.date_from, primaryProperty.date_to,
            primaryProperty.time_from, primaryProperty.time_to, bookingId]
        );
      }
    } else if (checkIn !== undefined || checkOut !== undefined ||
               checkInTime !== undefined || checkOutTime !== undefined) {
      await client.query(
        `UPDATE bookings
         SET check_in = $1, check_out = $2, check_in_time = $3, check_out_time = $4
         WHERE id = $5`,
        [legacyCheckIn, legacyCheckOut, legacyCheckInTime, legacyCheckOutTime, bookingId]
      );
    }

    await client.query(
      `UPDATE bookings SET status = $1, status_updated_at = now(),
         admin_status = CASE
           WHEN $1 = 'approved' THEN 'approved'
           WHEN $1 IN ('unavailable', 'cancelled') THEN 'rejected'
           ELSE admin_status
         END,
         meeting_point_note = CASE WHEN $6::boolean THEN $7 ELSE meeting_point_note END,
         amount_paid_kes = CASE WHEN $1 = 'approved' AND $5 > 0 THEN amount_paid_kes + $5 ELSE amount_paid_kes END,
         funds_counted = CASE WHEN $1 = 'approved' THEN TRUE ELSE funds_counted END,
         approved_at = CASE WHEN $1 = 'approved' THEN COALESCE(approved_at, now()) ELSE approved_at END,
         approved_by = CASE WHEN $1 = 'approved' AND $5 > 0 THEN $2 ELSE approved_by END,
         confirmed_at = CASE WHEN $1 = ANY($4::text[]) OR $1 = 'approved' THEN COALESCE(confirmed_at, now()) ELSE confirmed_at END,
         scheduled_at = CASE WHEN $1 = 'scheduled' THEN COALESCE(scheduled_at, now()) ELSE scheduled_at END,
         confirmation_admin_id = CASE WHEN $1 = ANY($4::text[]) OR ($1 = 'approved' AND $5 > 0) THEN $2 ELSE confirmation_admin_id END
       WHERE id = $3`,
      [status, adminId, bookingId, activeStatuses, approvalPayment?.amountKes || 0,
        meetingPointNote !== undefined, meetingPointNote?.trim() || null]
    );

    let emailDetails;
    if (newApproval) {
      const total = Number(booking.total_kes || 0);
      const nextAmountPaid = Number(booking.amount_paid_kes || 0) + approvalPayment.amountKes;
      const paymentKind = nextAmountPaid >= total ? "full" : booking.amount_paid_kes > 0 ? "balance" : "deposit";
      await client.query(
        `INSERT INTO booking_payments
           (booking_id, amount_kes, payment_kind, method, reference, notes, created_by_admin_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          bookingId,
          approvalPayment.amountKes,
          paymentKind,
          approvalPayment.method.trim(),
          approvalPayment.reference?.trim() || null,
          approvalPayment.notes?.trim() || "Funds received during booking approval",
          adminId,
        ]
      );
      const [propertyResult, activityResult, experienceResult, photographyResult] = await Promise.all([
        client.query(
          `SELECT b.id AS booking_id, b.name AS guest_name, b.email, b.total_kes, b.amount_paid_kes,
                  b.check_in::text, b.check_out::text, b.check_in_time::text, b.check_out_time::text,
                  b.item_type, b.add_photoshoot, b.photoshoot_fee_kes, b.photoshoot_slot,
                  b.meeting_point_note,
                  b.photography_location, b.photography_unit_size,
                  p.name AS property_name, p.location, p.house_number, p.wifi_password,
                  p.cleaner_contact, p.chef_contact, p.chef_extra_cost_note
           FROM bookings b
           LEFT JOIN properties p ON p.id = COALESCE(
             b.property_id,
             (SELECT bi.item_id FROM booking_items bi
              WHERE bi.booking_id = b.id AND bi.item_type = 'property'
              ORDER BY bi.created_at LIMIT 1)
           )
           WHERE b.id = $1`,
          [bookingId]
        ),
        client.query(
          `SELECT bi.date_from::text, bi.date_to::text, bi.time_from::text, bi.time_to::text,
                  COALESCE(t.name, bi.item_id) AS activity_name,
                  COALESCE(t.location, '') AS location,
                  COALESCE(v.phone, v.email, 'Contact the Vibrantcalmness team') AS coordinator_contact
           FROM booking_items bi
           LEFT JOIN tours t ON bi.item_type = 'tour' AND t.id = bi.item_id
           LEFT JOIN vendors v ON v.id = t.vendor_id
           WHERE bi.booking_id = $1 AND bi.item_type = 'tour'
           ORDER BY bi.date_from, bi.created_at`,
          [bookingId]
        ),
        client.query(
          `SELECT b.id AS booking_id, b.name AS guest_name, b.email, b.total_kes,
                  b.amount_paid_kes, b.scheduled_date::text, b.time_slot,
                  e.title AS experience_title, e.meeting_point, e.guide_contact,
                  e.what_to_bring, d.name AS destination_name
           FROM bookings b
           JOIN experiences e ON e.id = b.experience_id
           LEFT JOIN destinations d ON d.slug = e.destination_slug
           WHERE b.id = $1 AND b.item_type = 'experience'`,
          [bookingId]
        ),
        client.query(
          `SELECT b.item_type, b.photography_audience,
                  pp.title AS package_title, b.scheduled_date::text,
                  COALESCE(b.photoshoot_slot, b.time_slot) AS time_slot,
                  COALESCE(b.photography_location, p.location) AS shoot_location,
                  COALESCE(p.name, b.photography_location) AS property_name,
                  p.house_number, b.photography_unit_size,
                  b.latitude::text, b.longitude::text,
                  b.add_photoshoot
           FROM bookings b
           LEFT JOIN photography_packages pp ON pp.id = b.photography_package_id
           LEFT JOIN properties p ON p.id = b.property_id
           WHERE b.id = $1
             AND (b.item_type = 'photography' OR b.add_photoshoot = TRUE)`,
          [bookingId]
        ),
      ]);
      emailDetails = {
        booking: propertyResult.rows[0],
        activities: activityResult.rows,
        experience: experienceResult.rows[0] || null,
        photography: photographyResult.rows[0] || null,
        amountReceivedKes: approvalPayment.amountKes,
      };
    }

    const detail = await client.query(bookingDetailQuery(), [bookingId]);
    await client.query("COMMIT");
    return emailDetails
      ? { booking: detail.rows[0], emailDetails }
      : detail.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function recordBookingPayment({
  bookingId,
  amountKes,
  paymentKind,
  method,
  reference,
  notes,
  adminId,
}) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const bookingResult = await client.query(
      "SELECT * FROM bookings WHERE id = $1 FOR UPDATE",
      [bookingId]
    );
    const booking = bookingResult.rows[0];
    if (!booking) throw workflowError(404, "Booking request not found.");
    const total = Number(booking.total_kes || 0);
    const amountPaid = Number(booking.amount_paid_kes || 0);
    let nextAmountPaid = amountPaid;

    if (paymentKind === "refund") {
      if (amountKes > amountPaid) {
        throw workflowError(400, "A refund cannot exceed the amount previously received.");
      }
      nextAmountPaid -= amountKes;
    } else {
      if (["unavailable", "cancelled"].includes(booking.status)) {
        throw workflowError(409, "Payments cannot be added to unavailable or cancelled requests.");
      }
      const remaining = total - amountPaid;
      if (amountKes > remaining) {
        throw workflowError(400, "The payment cannot exceed the remaining balance.");
      }
      if (paymentKind === "full" && amountKes !== remaining) {
        throw workflowError(400, "A full payment must equal the remaining balance.");
      }
      nextAmountPaid += amountKes;
    }

    await client.query(
      `INSERT INTO booking_payments
         (booking_id, amount_kes, payment_kind, method, reference, notes, created_by_admin_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [bookingId, amountKes, paymentKind, method, reference || null, notes || null, adminId]
    );
    await client.query(
      "UPDATE bookings SET amount_paid_kes = $1, funds_counted = TRUE WHERE id = $2",
      [nextAmountPaid, bookingId]
    );

    const detail = await client.query(bookingDetailQuery(), [bookingId]);
    await client.query("COMMIT");
    return detail.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export { workflowError };
