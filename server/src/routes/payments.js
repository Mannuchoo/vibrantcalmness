import { Router } from "express";
import crypto from "node:crypto";
import { pool } from "../db.js";

export const paymentsRouter = Router();

paymentsRouter.post("/webhook", async (req, res) => {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET;
  const signature = req.header("x-payment-signature");
  if (!secret || !signature || !req.rawBody) {
    return res.status(401).json({ error: "Payment webhook authentication is not configured or signature is missing." });
  }
  const expected = crypto.createHmac("sha256", secret).update(req.rawBody).digest("hex");
  const supplied = Buffer.from(signature, "hex");
  const expectedBuffer = Buffer.from(expected, "hex");
  if (supplied.length !== expectedBuffer.length || !crypto.timingSafeEqual(supplied, expectedBuffer)) {
    return res.status(401).json({ error: "Invalid payment webhook signature." });
  }
  const { eventId, orderId, status, reference } = req.body || {};
  if (typeof eventId !== "string" || !eventId || typeof orderId !== "string" ||
      !["paid", "failed", "cancelled"].includes(status)) {
    return res.status(400).json({ error: "Webhook requires eventId, orderId and a valid payment status." });
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const event = await client.query(
      `INSERT INTO payment_webhook_events (event_id, order_id)
       VALUES ($1, $2) ON CONFLICT (event_id) DO NOTHING RETURNING event_id`,
      [eventId, orderId]
    );
    if (!event.rows.length) {
      await client.query("ROLLBACK");
      return res.json({ received: true, duplicate: true });
    }
    const payment = await client.query(
      `UPDATE payments SET status = $1, provider_reference = COALESCE($2, provider_reference),
                           updated_at = now()
       WHERE order_id = $3 RETURNING order_id`,
      [status, typeof reference === "string" ? reference : null, orderId]
    );
    if (!payment.rows.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Order payment not found." });
    }
    await client.query(
      "UPDATE orders SET payment_status = $1, status = CASE WHEN $1 = 'paid' THEN 'confirmed' ELSE status END WHERE id = $2",
      [status, orderId]
    );
    await client.query("COMMIT");
    res.json({ received: true });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("[payment webhook]", error);
    res.status(500).json({ error: "Could not process payment event." });
  } finally {
    client.release();
  }
});
