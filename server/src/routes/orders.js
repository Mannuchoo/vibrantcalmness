import { Router } from "express";
import { pool, query } from "../db.js";
import { validatePhoneNumber } from "../../utils/phoneValidator.js";

export const ordersRouter = Router();

ordersRouter.post("/", async (req, res) => {
  const { items, phone, latitude, longitude, paymentOption, idempotencyToken } = req.body;
  let token = idempotencyToken || req.header("idempotency-key");
  if (typeof token !== "string" || token.trim().length < 16 || token.length > 200) {
    return res.status(400).json({ error: "Provide an idempotency token between 16 and 200 characters." });
  }
  token = token.trim();
  const phoneValidation = validatePhoneNumber(phone);
  if (!phoneValidation.isValid) return res.status(400).json({ error: phoneValidation.error });
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
      !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    return res.status(400).json({ error: "Valid delivery latitude and longitude are required." });
  }
  if (!Array.isArray(items) || items.length === 0 || items.length > 50 ||
      items.some((item) => !item || typeof item.commodityId !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(item.commodityId) ||
        !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 100)) {
    return res.status(400).json({ error: "Select one or more valid commodities and quantities." });
  }
  if (new Set(items.map((item) => item.commodityId)).size !== items.length) {
    return res.status(400).json({ error: "Each commodity may only appear once in the order." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const existing = await client.query(
      `SELECT o.*, p.status AS payment_status, p.prompt_status
       FROM orders o LEFT JOIN payments p ON p.order_id = o.id
       WHERE o.idempotency_token = $1`,
      [token]
    );
    if (existing.rows.length) {
      await client.query("ROLLBACK");
      return res.status(200).json({ order: existing.rows[0], duplicate: true });
    }

    const productIds = items.map((item) => item.commodityId);
    const products = await client.query(
      `SELECT id, name, price_kes FROM commodities
       WHERE id = ANY($1::uuid[]) AND is_active = TRUE FOR SHARE`,
      [productIds]
    );
    if (products.rows.length !== items.length) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "One or more selected commodities are unavailable." });
    }
    const byId = new Map(products.rows.map((product) => [product.id, product]));
    const lines = items.map((item) => {
      const product = byId.get(item.commodityId);
      return { product, quantity: item.quantity, total: Number(product.price_kes) * item.quantity };
    });
    const total = lines.reduce((sum, line) => sum + line.total, 0);
    if (!Number.isSafeInteger(total) || total < 1 || total > 2147483647) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Order total is invalid." });
    }
    if (!["full", "deposit"].includes(paymentOption) ||
        (total <= 500 && paymentOption !== "full")) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: total <= 500
        ? "Orders of 500 KES or less require full payment."
        : "Choose full payment or a 50% deposit." });
    }

    const amountDue = paymentOption === "deposit" ? Math.ceil(total / 2) : total;
    const orderResult = await client.query(
      `INSERT INTO orders
       (idempotency_token, buyer_phone, latitude, longitude, total_kes, payment_option, amount_due_kes)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [token, phone.trim(), latitude, longitude, total, paymentOption, amountDue]
    );
    const order = orderResult.rows[0];
    for (const line of lines) {
      await client.query(
        `INSERT INTO order_items
         (order_id, commodity_id, commodity_name, quantity, unit_price_kes, line_total_kes)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [order.id, line.product.id, line.product.name, line.quantity, line.product.price_kes, line.total]
      );
    }
    const payment = await client.query(
      `INSERT INTO payments (order_id, amount_kes, prompt_status)
       VALUES ($1, $2, $3) RETURNING *`,
      [order.id, amountDue, "not_configured"]
    );
    await client.query("COMMIT");

    let promptStatus = payment.rows[0].prompt_status;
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
          body: JSON.stringify({ orderId: order.id, phone: phone.trim(), amountKes: amountDue }),
        });
        if (!response.ok) throw new Error(`Payment provider returned HTTP ${response.status}`);
        const providerResult = await response.json();
        const updated = await query(
          `UPDATE payments SET prompt_status = 'sent', provider_reference = $1, updated_at = now()
           WHERE order_id = $2 RETURNING prompt_status`,
          [providerResult.reference || null, order.id]
        );
        promptStatus = updated.rows[0].prompt_status;
      } catch (error) {
        console.error("[payment prompt]", error);
        await query("UPDATE payments SET prompt_status = 'failed', updated_at = now() WHERE order_id = $1", [order.id]);
        promptStatus = "failed";
      }
    }
    return res.status(201).json({ order, payment: { ...payment.rows[0], prompt_status: promptStatus }, lines, totalKes: total });
  } catch (error) {
    await client.query("ROLLBACK");
    if (error.code === "23505") {
      const duplicate = await query(
        `SELECT o.*, p.status AS payment_status, p.prompt_status
         FROM orders o LEFT JOIN payments p ON p.order_id = o.id
         WHERE o.idempotency_token = $1`,
        [token]
      );
      if (duplicate.rows.length) return res.status(200).json({ order: duplicate.rows[0], duplicate: true });
    }
    console.error("[order checkout]", error);
    res.status(500).json({ error: "Could not place order." });
  } finally {
    client.release();
  }
});

ordersRouter.get("/:id", async (req, res) => {
  try {
    const result = await query(
      `SELECT o.id, o.total_kes, o.amount_due_kes, o.payment_option, o.status,
              o.payment_status, p.prompt_status, p.provider_reference
       FROM orders o LEFT JOIN payments p ON p.order_id = o.id WHERE o.id = $1`,
      [req.params.id]
    );
    if (!result.rows.length) return res.status(404).json({ error: "Order not found." });
    res.json(result.rows[0]);
  } catch (error) {
    console.error("[order status]", error);
    res.status(500).json({ error: "Could not load order status." });
  }
});
