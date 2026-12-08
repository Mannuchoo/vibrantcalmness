export function requireVerifiedAdmin(req, res, next) {
  const admin = req.admin;
  if (!admin || !admin.is_email_verified || !admin.is_phone_verified) {
    return res.status(403).json({ error: "Verify both admin email and phone before publishing listings or commodities." });
  }
  return next();
}
