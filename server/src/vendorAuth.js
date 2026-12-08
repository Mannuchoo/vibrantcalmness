import "dotenv/config";
import { query } from "./db.js";

/**
 * Vendor authentication — per-vendor shared secret.
 *
 * Vendors (hosts & guides) authenticate with their own `api_token` sent in
 * the `x-vendor-token` header. This is the same "good enough for a prototype"
 * shared-secret model as the admin token in adminAuth.js; swap in real login
 * (sessions/JWT) before a public launch.
 *
 * On success, attaches the vendor row to `req.vendor`.
 */
export async function requireVendor(req, res, next) {
  const token = req.header("x-vendor-token");
  if (!token) {
    return res.status(401).json({ error: "Missing vendor token" });
  }
  try {
    const result = await query("SELECT * FROM vendors WHERE api_token = $1", [token]);
    if (result.rows.length === 0) {
      return res.status(401).json({ error: "Invalid vendor token" });
    }
    req.vendor = result.rows[0];
    if (req.method === "POST" && ["/commodities", "/listings"].includes(req.path) &&
        (!req.vendor.is_email_verified || !req.vendor.is_phone_verified)) {
      return res.status(403).json({ error: "Verify both email and phone before posting listings or commodities" });
    }
    next();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Vendor auth failed" });
  }
}
