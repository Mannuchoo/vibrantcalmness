import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { query } from "../db.js";

export const authRouter = Router();

authRouter.post("/admin/login", async (req, res) => {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  if (!email || !password) {
    return res.status(400).json({ error: "Email and password are required." });
  }
  if (email.length > 254 || Buffer.byteLength(password, "utf8") > 72) {
    return res.status(400).json({ error: "Email or password is too long." });
  }

  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    return res.status(500).json({ error: "Server JWT_SECRET must be configured with at least 32 characters." });
  }

  try {
    const result = await query(
      `SELECT id, name, email, phone, password_hash,
              is_email_verified, is_phone_verified
       FROM admins WHERE lower(email) = $1`,
      [email]
    );
    const admin = result.rows[0];
    if (!admin?.password_hash || !(await bcrypt.compare(password, admin.password_hash))) {
      return res.status(401).json({ error: "Invalid email or password." });
    }
    if (!admin.is_email_verified || !admin.is_phone_verified) {
      return res.status(403).json({ error: "Admin email and phone must both be verified before signing in." });
    }

    const token = jwt.sign({ role: "admin" }, secret, {
      subject: admin.id,
      expiresIn: "8h",
    });
    return res.json({
      token,
      admin: {
        id: admin.id,
        name: admin.name,
        email: admin.email,
        phone: admin.phone,
      },
    });
  } catch (error) {
    console.error("[admin login]", error);
    return res.status(500).json({ error: "Could not sign in." });
  }
});
