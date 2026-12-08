import "dotenv/config";
import jwt from "jsonwebtoken";
import { query } from "./db.js";

const unauthorized = (res) => res.status(401).json({ error: "Unauthorized" });

export async function requireAdmin(req, res, next) {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    return res.status(500).json({ error: "Server JWT_SECRET must be configured with at least 32 characters." });
  }

  const authorization = req.header("authorization") || "";
  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : req.header("x-admin-token");
  if (!token) return unauthorized(res);

  let claims;
  try {
    claims = jwt.verify(token, secret);
  } catch (error) {
    if (["JsonWebTokenError", "TokenExpiredError", "NotBeforeError"].includes(error.name)) {
      return unauthorized(res);
    }
    console.error("[admin auth] Could not verify token", error);
    return res.status(500).json({ error: "Could not authenticate admin." });
  }

  if (!claims || typeof claims !== "object" || claims.role !== "admin" || !claims.sub) {
    return unauthorized(res);
  }

  try {
    const result = await query(
      `SELECT id, name, email, phone, is_email_verified, is_phone_verified
       FROM admins WHERE id = $1`,
      [claims.sub]
    );
    const admin = result.rows[0];
    if (!admin) return unauthorized(res);
    req.admin = admin;
    return next();
  } catch (error) {
    console.error("[admin auth] Could not load admin", error);
    return res.status(500).json({ error: "Could not authenticate admin." });
  }
}
