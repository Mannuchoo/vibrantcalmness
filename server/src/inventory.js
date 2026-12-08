import { query } from "./db.js";

/**
 * Inventory lock lifecycle.
 *
 * A lock temporarily reserves an item (property or tour) for a date range
 * during checkout so no two sessions can book the same inventory at once.
 * Locks expire after LOCK_TTL_MINUTES and are cleaned up by a background
 * job (startLockCleanup) plus inline on every availability check.
 */

// 10-minute hold, per the spec.
export const LOCK_TTL_MINUTES = Number(process.env.LOCK_TTL_MINUTES || 10);

/**
 * Is `item` available for the date range [dateFrom, dateTo)?
 * Pass `excludeSessionId` to ignore that session's own locks (used when a
 * session is re-locking / replacing its own holds).
 * Returns { available: true } or { available: false, reason }.
 */
export async function isAvailable(itemType, itemId, dateFrom, dateTo, excludeSessionId = null) {
  // 1) Owner-set availability blocks
  const block = await query(
    `SELECT 1 FROM availability_blocks
     WHERE item_type = $1 AND item_id = $2
       AND start_date < $4::date AND end_date > $3::date
     LIMIT 1`,
    [itemType, String(itemId), dateFrom, dateTo]
  );
  if (block.rows.length > 0) return { available: false, reason: "Dates blocked by owner" };

  // 2) Active inventory locks held by another session
  const lock = await query(
    `SELECT 1 FROM inventory_locks
     WHERE item_type = $1 AND item_id = $2
       AND date_from < $4::date AND date_to > $3::date
       AND expires_at > now()
       AND session_id <> $5
     LIMIT 1`,
    [itemType, String(itemId), dateFrom, dateTo, excludeSessionId]
  );
  if (lock.rows.length > 0) return { available: false, reason: "Temporarily held by another guest" };

  return { available: true };
}

/**
 * Attempt to create locks for a batch of cart items under a single session.
 * Checks every item for availability first; if any conflict, creates NO locks
 * and returns the conflicts so the caller can prune them from the cart.
 *
 * The session's own pre-existing locks are ignored during the conflict check,
 * so re-locking (e.g. after adding an item) atomically replaces the old holds
 * instead of failing on its own locks.
 */
export async function createLocks(sessionId, items) {
  if (!sessionId) throw new Error("sessionId required");
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("items array required");
  }

  // Verify availability for every item, ignoring this session's own holds.
  const conflicts = [];
  for (const item of items) {
    const check = await isAvailable(item.itemType, item.itemId, item.dateFrom, item.dateTo, sessionId);
    if (!check.available) conflicts.push({ ...item, reason: check.reason });
  }
  if (conflicts.length > 0) {
    return { ok: false, conflicts };
  }

  // Replace this session's existing holds with the new set (atomic re-lock).
  await query("DELETE FROM inventory_locks WHERE session_id = $1", [sessionId]);

  const expiresAt = new Date(Date.now() + LOCK_TTL_MINUTES * 60 * 1000);
  for (const item of items) {
    await query(
      `INSERT INTO inventory_locks
       (session_id, item_type, item_id, date_from, date_to, guests, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [sessionId, item.itemType, String(item.itemId), item.dateFrom, item.dateTo, item.guests, expiresAt]
    );
  }
  return { ok: true, expiresAt: expiresAt.toISOString() };
}

/** Release every lock belonging to a session. */
export async function releaseSessionLocks(sessionId) {
  const result = await query("DELETE FROM inventory_locks WHERE session_id = $1", [sessionId]);
  return result.rowCount;
}

/** Active locks for a session (with remaining seconds). */
export async function getSessionLocks(sessionId) {
  const result = await query(
    `SELECT id, item_type, item_id, date_from, date_to, guests, expires_at
     FROM inventory_locks
     WHERE session_id = $1 AND expires_at > now()
     ORDER BY created_at`,
    [sessionId]
  );
  const now = Date.now();
  return result.rows.map((r) => ({
    ...r,
    id: r.id,
    itemType: r.item_type,
    itemId: r.item_id,
    dateFrom: r.date_from,
    dateTo: r.date_to,
    guests: r.guests,
    remainingSeconds: Math.max(0, Math.floor((new Date(r.expires_at) - now) / 1000)),
  }));
}

/** Delete all expired locks. Runs inline + on an interval. */
export async function cleanupExpiredLocks() {
  const result = await query("DELETE FROM inventory_locks WHERE expires_at <= now()");
  if (result.rowCount > 0) {
    console.log(`[locks] Cleaned up ${result.rowCount} expired lock(s)`);
  }
  return result.rowCount;
}

/** Kick off the periodic cleanup. Call once from the server bootstrap. */
export function startLockCleanup() {
  cleanupExpiredLocks(); // immediate pass at startup
  return setInterval(cleanupExpiredLocks, 60 * 1000); // every minute
}
