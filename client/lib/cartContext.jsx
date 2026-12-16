"use client";

import { createContext, useContext, useEffect, useState, useRef, useCallback } from "react";
import { api, apiBaseUrl, addDays } from "./api.js";

const CartContext = createContext(null);
export const useCart = () => useContext(CartContext);

const STORAGE_CART = "vibrantcalmness_cart_v1";
const STORAGE_SESSION = "vibrantcalmness_session_v1";

/**
 * Central cart + inventory-lock state.
 *
 * Lifecycle:
 *   items added → ensureLocked() reserves inventory (clear + re-create) →
 *   countdown ticks for 10 min → on expiry the locks are released and the
 *   status flips to "expired" (user re-reserves) → checkout() validates the
 *   active locks, writes the booking, then clears everything.
 */
export function CartProvider({ children }) {
  const [items, setItems] = useState([]);
  const [sessionId, setSessionId] = useState(null);
  const [lockStatus, setLockStatus] = useState("idle"); // idle|locking|locked|expired|conflict
  const [lockExpiry, setLockExpiry] = useState(null);
  const [conflicts, setConflicts] = useState([]);
  const [checkoutState, setCheckoutState] = useState("idle"); // idle|processing|done|error

  const itemsRef = useRef(items);
  const expiryRef = useRef(lockExpiry);

  // --- init session + restore persisted cart --------------------------------
  useEffect(() => {
    let s = localStorage.getItem(STORAGE_SESSION);
    if (!s) {
      s = "sess_" + Math.random().toString(36).slice(2, 10) + Date.now();
      localStorage.setItem(STORAGE_SESSION, s);
    }
    setSessionId(s);
    const saved = localStorage.getItem(STORAGE_CART);
    if (saved) {
      try {
        setItems(JSON.parse(saved));
      } catch {}
    }
  }, []);

  // --- persist cart ---------------------------------------------------------
  useEffect(() => {
    if (items.length) localStorage.setItem(STORAGE_CART, JSON.stringify(items));
    else localStorage.removeItem(STORAGE_CART);
  }, [items]);

  // --- keep refs live -------------------------------------------------------
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);
  useEffect(() => {
    expiryRef.current = lockExpiry;
  }, [lockExpiry]);

  // --- cart mutations -------------------------------------------------------
  const addToCart = (item) => {
    setLockStatus("idle");
    setLockExpiry(null);
    setItems((prev) => {
      const exists = prev.find(
        (x) =>
          x.itemType === item.itemType &&
          x.itemId === item.itemId &&
          x.dateFrom === item.dateFrom &&
          x.dateTo === item.dateTo
      );
      if (exists) return prev;
      return [...prev, { ...item, uid: crypto.randomUUID() }];
    });
  };

  const removeFromCart = (uid) => {
    setLockStatus("idle");
    setLockExpiry(null);
    setItems((prev) => prev.filter((x) => x.uid !== uid));
  };
  const updateGuests = (uid, guests) => {
    setLockStatus("idle");
    setLockExpiry(null);
    setItems((prev) => prev.map((x) => (x.uid === uid ? { ...x, guests } : x)));
  };
  const clearCart = () => {
    setItems([]);
    setLockStatus("idle");
    setLockExpiry(null);
    setConflicts([]);
  };

  // --- inventory locking ----------------------------------------------------
  const ensureLocked = useCallback(async () => {
    const cart = itemsRef.current;
    const sid = localStorage.getItem(STORAGE_SESSION);
    if (!cart.length || !sid) return;
    setLockStatus("locking");
    try {
      // The server atomically replaces this session's existing holds with the
      // new set, so a re-reserve never trips a false "temporarily held"
      // conflict on its own locks.
      const resp = await api.lockInventory(sid, cart.map(toLockPayload));
      setLockExpiry(resp.expiresAt);
      setLockStatus("locked");
      setConflicts([]);
    } catch (e) {
      if (e.status === 409) {
        setConflicts(e.body?.conflicts || []);
        setLockStatus("conflict");
        const bad = new Set(
          (e.body?.conflicts || []).map((c) => `${c.itemType}:${c.itemId}:${c.dateFrom}:${c.dateTo}`)
        );
        setItems((prev) =>
          prev.filter((x) => !bad.has(`${x.itemType}:${x.itemId}:${x.dateFrom}:${x.dateTo}`))
        );
      } else {
        setLockStatus("idle");
      }
    }
  }, []);

  // Re-lock automatically while not already locked (covers adds + recovery).
  useEffect(() => {
    if (!sessionId) return;
    if (items.length && lockStatus !== "locked" && lockStatus !== "locking") {
      ensureLocked();
    }
  }, [items, sessionId, lockStatus, ensureLocked]);

  // --- countdown ------------------------------------------------------------
  useEffect(() => {
    if (lockStatus !== "locked" || !lockExpiry) return;
    const id = setInterval(() => {
      const remaining = new Date(expiryRef.current) - Date.now();
      if (remaining <= 0) {
        setLockStatus("expired");
        setLockExpiry(null);
        const sid = localStorage.getItem(STORAGE_SESSION);
        if (sid) api.releaseLocks(sid).catch(() => {});
      }
    }, 1000);
    return () => clearInterval(id);
  }, [lockStatus, lockExpiry]);

  // --- release locks on unmount (best-effort via sendBeacon) ----------------
  useEffect(() => {
    return () => {
      const sid = localStorage.getItem(STORAGE_SESSION);
      const baseUrl = apiBaseUrl();
      if (sid && baseUrl) {
        const payload = JSON.stringify({ sessionId: sid });
        navigator.sendBeacon(
          `${baseUrl}/locks/release`,
          payload
        );
      }
    };
  }, []);

  // --- checkout -------------------------------------------------------------
  const checkout = async (buyer) => {
    const sid = localStorage.getItem(STORAGE_SESSION);
    setCheckoutState("processing");
    try {
      const resp = await api.checkout({
        sessionId: sid,
        buyer,
        items: items.map((i) => ({
          itemType: i.itemType,
          itemId: i.itemId,
          dateFrom: i.dateFrom,
          dateTo: i.dateTo,
          guests: i.guests,
          timeSlot: i.timeSlot,
        })),
      });
      setCheckoutState("done");
      localStorage.removeItem(STORAGE_CART);
      setLockStatus("idle");
      setLockExpiry(null);
      setConflicts([]);
      return resp;
    } catch (e) {
      if (e.status === 409) setLockStatus("expired");
      setCheckoutState("error");
      throw e;
    }
  };

  // --- derived values -------------------------------------------------------
  const subtotal = items.reduce((sum, i) => {
    if (i.itemType === "property") return sum + i.price * i.nights;
    if (i.itemType === "photography") return sum + i.price;
    return sum + i.price * i.guests;
  }, 0);
  const amountDue = subtotal <= 500 ? subtotal : Math.ceil(subtotal / 2);
  const itemCount = items.length;
  const remainingSeconds = lockExpiry
    ? Math.max(0, Math.floor((new Date(lockExpiry) - Date.now()) / 1000))
    : 0;

  const value = {
    items,
    addToCart,
    removeFromCart,
    updateGuests,
    clearCart,
    sessionId,
    lockStatus,
    lockExpiry,
    remainingSeconds,
    conflicts,
    ensureLocked,
    releaseLocks: () => {
      const sid = localStorage.getItem(STORAGE_SESSION);
      api.releaseLocks(sid).catch(() => {});
      setLockStatus("idle");
      setLockExpiry(null);
    },
    checkout,
    checkoutState,
    subtotal,
    paymentOption: subtotal <= 500 ? "full" : "deposit",
    amountDue,
    itemCount,
  };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

// Normalise a cart item to the lock-payload shape the server expects.
function toLockPayload(i) {
  return {
    itemType: i.itemType,
    itemId: i.itemId,
    dateFrom: i.dateFrom,
    dateTo: i.dateTo,
    guests: i.guests,
  };
}
// Convenience: build a tour cart item (single date → next day).
export function tourToCartItem(tour, date, guests = 1) {
  return {
    itemType: "tour",
    itemId: tour.id,
    name: tour.name,
    location: tour.location,
    type: tour.type,
    price: tour.price,
    dateFrom: date,
    dateTo: addDays(date, 1),
    guests,
    image_url: tour.image_url,
  };
}

// Convenience: build a property cart item from a stay dates range.
export function propertyToCartItem(property, dateFrom, dateTo, guests = 1) {
  const nights = Math.round((new Date(dateTo) - new Date(dateFrom)) / 86400000);
  return {
    itemType: "property",
    itemId: property.id,
    name: property.name,
    location: property.location,
    type: property.type,
    price: property.price,
    dateFrom,
    dateTo,
    guests,
    nights,
    image_url: property.image_url,
  };
}
