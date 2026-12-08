"use client";

import { Wallet, TrendingUp, Percent, CheckCircle2 } from "lucide-react";
import { currency } from "../lib/api.js";

/**
 * PayoutCard — gross ⇄ commission ⇄ net summary for a vendor.
 *
 * The server stores per-booking vendor_earnings rows where
 *   commission = gross × vendor.commission_rate
 *   net        = gross − commission
 * This component just renders the aggregate + a line-item breakdown.
 */
export default function PayoutCard({ summary, earnings = [], title = "Payouts" }) {
  const gross = Number(summary?.gross || 0);
  const commission = Number(summary?.commission || 0);
  const net = Number(summary?.net || 0);
  const orders = Number(summary?.orders || 0);
  const rate = gross > 0 ? Math.round((commission / gross) * 1000) / 10 : 0;

  return (
    <div className="card" style={{ padding: 20 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
        <Wallet size={18} className="text-ocean" />
        <h3 className="f-display text-ink" style={{ fontSize: 18, margin: 0 }}>{title}</h3>
      </div>

      <div className="grid grid-3" style={{ gap: 12 }}>
        <div style={{ background: "rgba(15,41,74,0.06)", borderRadius: 8, padding: 14 }}>
          <p className="f-mono text-ink-50" style={{ fontSize: 10, textTransform: "uppercase", display: "flex", alignItems: "center", gap: 4 }}>
            <TrendingUp size={12} /> Gross payout
          </p>
          <p className="f-mono text-ink" style={{ fontSize: 18, marginTop: 6 }}>{currency(gross)}</p>
        </div>
        <div style={{ background: "rgba(37,99,235,0.1)", borderRadius: 8, padding: 14 }}>
          <p className="f-mono text-ink-50" style={{ fontSize: 10, textTransform: "uppercase", display: "flex", alignItems: "center", gap: 4 }}>
            <Percent size={12} /> Platform fee · {rate}%
          </p>
          <p className="f-mono text-gold" style={{ fontSize: 18, marginTop: 6 }}>{currency(commission)}</p>
        </div>
        <div style={{ background: "rgba(15,41,74,0.12)", borderRadius: 8, padding: 14 }}>
          <p className="f-mono text-ink-50" style={{ fontSize: 10, textTransform: "uppercase", display: "flex", alignItems: "center", gap: 4 }}>
            <CheckCircle2 size={12} /> Net to you
          </p>
          <p className="f-mono text-ocean" style={{ fontSize: 18, marginTop: 6 }}>{currency(net)}</p>
        </div>
      </div>

      <p className="f-mono text-ink-50" style={{ fontSize: 10, textTransform: "uppercase", marginTop: 16 }}>
        {orders} order{orders === 1 ? "" : "s"}
      </p>

      {earnings.length > 0 && (
        <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 6 }}>
          {earnings.map((e, i) => (
            <div key={i} className="f-mono" style={{ display: "flex", justifyContent: "space-between", fontSize: 11, padding: "8px 10px", background: "var(--paper)", border: "1px solid var(--sand-2)", borderRadius: 6 }}>
              <span className="text-ink-60">
                {new Date(e.booked_at || Date.now()).toLocaleDateString("en-GB", { day: "numeric", month: "short" })} · {String(e.status || "").toUpperCase()}
              </span>
              <span className="text-ink">
                {currency(Number(e.gross_amount))} − {currency(Number(e.commission_amount))} = <b className="text-ocean">{currency(Number(e.net_amount))}</b>
              </span>
            </div>
          ))}
        </div>
      )}
      {earnings.length === 0 && (
        <p className="text-ink-60" style={{ fontSize: 13, marginTop: 8 }}>No payouts yet — they appear once bookings are confirmed.</p>
      )}
    </div>
  );
}