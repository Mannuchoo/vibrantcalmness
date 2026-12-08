import { Router } from "express";
import { createLocks, releaseSessionLocks, getSessionLocks } from "../inventory.js";

/**
 * Module 2 — temporary inventory locks for the multi-item cart.
 *
 *   POST /api/locks                 { sessionId, items }  → create holds (10 min)
 *   POST /api/locks/release         { sessionId }        → release holds
 *   GET  /api/locks/:sessionId      → active locks + remaining TTL
 */
export const inventoryRouter = Router();

// POST /api/locks — reserve inventory for a checkout session
inventoryRouter.post("/", async (req, res) => {
  const { sessionId, items } = req.body;
  if (!sessionId) return res.status(400).json({ error: "sessionId required" });
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: "items array required" });
  }
  try {
    const result = await createLocks(sessionId, items);
    if (!result.ok) {
      return res.status(409).json({ error: "Some items are unavailable", conflicts: result.conflicts });
    }
    res.status(201).json({ ok: true, expiresAt: result.expiresAt });
  } catch (err) {
    console.error("[locks]", err);
    res.status(500).json({ error: "Could not lock inventory" });
  }
});

// GET /api/locks/:sessionId — active locks for a session
inventoryRouter.get("/:sessionId", async (req, res) => {
  const { sessionId } = req.params;
  const locks = await getSessionLocks(sessionId);
  const expiresAt = locks.length ? locks.reduce((latest, l) =>
    l.expires_at > latest ? l.expires_at : latest, locks[0].expires_at) : null;
  res.json({ locks, expiresAt });
});

// POST /api/locks/release — release all holds for a session
inventoryRouter.post("/release", async (req, res) => {
  const { sessionId } = req.body;
  if (!sessionId) return res.status(400).json({ error: "sessionId required" });
  const released = await releaseSessionLocks(sessionId);
  res.json({ released });
});

// DELETE /api/locks/:sessionId/:id — release a single lock
inventoryRouter.delete("/:sessionId/:id", async (req, res) => {
  const { id } = req.params;
  const result = await query(
    "DELETE FROM inventory_locks WHERE id = $1 RETURNING id",
    [id]
  );
  if (result.rows.length === 0) return res.status(404).json({ error: "Lock not found" });
  res.json({ deleted: id });
});
