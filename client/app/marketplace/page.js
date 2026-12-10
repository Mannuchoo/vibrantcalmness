"use client";

import { useEffect, useMemo, useState } from "react";
import { MapPin, Minus, Plus, ShoppingBag, MapPinned, LoaderCircle } from "lucide-react";
import { apiBaseUrl } from "../../lib/api.js";
import PhoneField from "../../components/PhoneField.jsx";
import { validatePhoneNumber } from "../../src/utils/phoneValidator.js";
const money = (amount) => `KES ${Number(amount).toLocaleString("en-KE")}`;

export default function Marketplace() {
  const [products, setProducts] = useState([]);
  const [quantities, setQuantities] = useState({});
  const [phone, setPhone] = useState("");
  const [coordinates, setCoordinates] = useState(null);
  const [paymentOption, setPaymentOption] = useState("full");
  const [message, setMessage] = useState("");
  const [order, setOrder] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const baseUrl = apiBaseUrl();
    if (!baseUrl) {
      setMessage("The marketplace backend is not connected to this preview yet.");
      return;
    }
    fetch(`${baseUrl}/commodities`)
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load the marketplace.");
        setProducts(await response.json());
      })
      .catch((error) => setMessage(error.message));
  }, []);

  const selected = useMemo(() => products
    .filter((product) => quantities[product.id] > 0)
    .map((product) => ({ commodityId: product.id, quantity: quantities[product.id] })), [products, quantities]);
  const estimate = products.reduce((sum, product) =>
    sum + Number(product.price_kes) * (quantities[product.id] || 0), 0);

  useEffect(() => {
    if (estimate <= 500) setPaymentOption("full");
  }, [estimate]);

  useEffect(() => {
    const orderId = order?.order?.id;
    if (!orderId || order.payment?.prompt_status !== "sent") return undefined;
    const baseUrl = apiBaseUrl();
    if (!baseUrl) return undefined;
    const timer = setInterval(async () => {
      try {
        const response = await fetch(`${baseUrl}/orders/${orderId}`);
        const status = await response.json();
        if (!response.ok) throw new Error(status.error || "Could not refresh payment status.");
        setOrder((current) => ({
          ...current,
          order: { ...current.order, ...status },
          payment: { ...current.payment, status: status.payment_status },
        }));
        if (status.payment_status !== "pending") clearInterval(timer);
      } catch (error) {
        setMessage(error.message);
        clearInterval(timer);
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [order?.order?.id, order?.payment?.prompt_status]);

  const locate = () => {
    setMessage("");
    if (!navigator.geolocation) {
      setMessage("This browser does not support geolocation.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setCoordinates({ latitude: coords.latitude, longitude: coords.longitude });
        setMessage("Delivery coordinates captured.");
      },
      (error) => setMessage(`Location unavailable: ${error.message}`),
      { enableHighAccuracy: true, timeout: 15000 }
    );
  };

  const checkout = async (event) => {
    event.preventDefault();
    const phoneValidation = validatePhoneNumber(phone);
    if (!phoneValidation.isValid) {
      setMessage(phoneValidation.error);
      return;
    }
    if (!selected.length || !coordinates) {
      setMessage("Add an item, phone number and delivery location before checking out.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const baseUrl = apiBaseUrl();
      if (!baseUrl) throw new Error("The marketplace backend is not connected to this preview yet.");
      const response = await fetch(`${baseUrl}/orders`, {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() },
        body: JSON.stringify({ items: selected, phone, ...coordinates, paymentOption }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not place your order.");
      setOrder(payload);
      setQuantities({});
      setMessage(payload.payment?.prompt_status === "sent"
        ? "Payment prompt sent to your phone."
        : payload.payment?.prompt_status === "failed"
          ? "Order placed, but the phone payment prompt could not be sent."
          : "Order placed. Payment provider setup is pending.");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="max-w-5" style={{ paddingTop: 48, paddingBottom: 72 }}>
      <header style={{ maxWidth: 760, marginBottom: 28 }}>
        <p className="f-mono text-ocean" style={{ fontSize: 11, textTransform: "uppercase" }}>Local marketplace</p>
        <h1 className="f-display text-ink" style={{ fontSize: 38, marginTop: 8 }}>Good finds for your Kenya trip.</h1>
        <p className="text-ink-70" style={{ fontSize: 16 }}>Book local experiences and essentials. Guest checkout is welcome.</p>
      </header>
      <div className="grid grid-3" style={{ gap: 18 }}>
        <section style={{ gridColumn: "span 2" }}>
          <div className="grid grid-2">
            {products.map((product) => (
              <article key={product.id} className="card" style={{ overflow: "hidden" }}>
                {product.image_url && <img src={product.image_url} alt="" style={{ width: "100%", height: 190, objectFit: "cover" }} />}
                <div style={{ padding: 18 }}>
                  <span className="pill">{product.category}</span>
                  <h2 className="f-display text-ink" style={{ fontSize: 19, margin: "12px 0 6px" }}>{product.name}</h2>
                  <p className="text-ink-70" style={{ fontSize: 14, minHeight: 40 }}>{product.description}</p>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 18 }}>
                    <strong className="f-mono text-ocean">{money(product.price_kes)}</strong>
                    <div className="quantity-control">
                      <button type="button" aria-label={`Remove one ${product.name}`} disabled={!quantities[product.id]}
                        onClick={() => setQuantities((current) => ({ ...current, [product.id]: Math.max(0, (current[product.id] || 0) - 1) }))}><Minus size={15} /></button>
                      <span>{quantities[product.id] || 0}</span>
                      <button type="button" aria-label={`Add one ${product.name}`}
                        onClick={() => setQuantities((current) => ({ ...current, [product.id]: (current[product.id] || 0) + 1 }))}><Plus size={15} /></button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
            {!products.length && !message && <p>Loading marketplace…</p>}
          </div>
        </section>
        <aside className="card" style={{ padding: 22, height: "fit-content", position: "sticky", top: 100 }}>
          <h2 className="f-display text-ink" style={{ fontSize: 22, display: "flex", gap: 8, alignItems: "center" }}><ShoppingBag size={20} /> Checkout</h2>
          <p className="text-ink-70" style={{ fontSize: 14, marginTop: 8 }}>Estimated total <strong className="text-ocean">{money(estimate)}</strong></p>
          {estimate > 500 && (
            <fieldset style={{ border: 0, padding: 0, margin: "16px 0" }}>
              <legend className="f-mono" style={{ fontSize: 11, marginBottom: 8 }}>PAYMENT AMOUNT</legend>
              <label className="payment-choice"><input type="radio" name="payment" value="full" checked={paymentOption === "full"} onChange={() => setPaymentOption("full")} /> Full payment · {money(estimate)}</label>
              <label className="payment-choice"><input type="radio" name="payment" value="deposit" checked={paymentOption === "deposit"} onChange={() => setPaymentOption("deposit")} /> 50% deposit · {money(Math.ceil(estimate / 2))}</label>
            </fieldset>
          )}
          {estimate > 0 && estimate <= 500 && <p className="f-mono" style={{ fontSize: 11 }}>Orders up to KES 500 require full payment.</p>}
          <form onSubmit={checkout} className="grid" style={{ gap: 12 }}>
            <PhoneField id="order-phone" label="Phone number for payment prompt" value={phone} required
              onChange={(value) => { setPhone(value); setMessage(""); }} />
            <button type="button" className="btn-paper f-mono geo-button" onClick={locate}>
              <MapPinned size={16} /> {coordinates ? "Delivery location captured" : "Share delivery location"}
            </button>
            {coordinates && <p className="f-mono text-ink-60" style={{ fontSize: 10 }}><MapPin size={12} /> {coordinates.latitude.toFixed(5)}, {coordinates.longitude.toFixed(5)}</p>}
            <button className="btn-ocean f-mono" disabled={busy || !selected.length || !validatePhoneNumber(phone).isValid} style={{ borderRadius: 999, padding: "14px 16px", display: "flex", justifyContent: "center", gap: 8, alignItems: "center" }}>
              {busy ? <><LoaderCircle className="spin" size={16} /> Processing</> : "Place order"}
            </button>
          </form>
          {message && <p role="status" style={{ fontSize: 13, marginTop: 12 }}>{message}</p>}
          {order && <p className="f-mono text-ocean" style={{ fontSize: 11, marginTop: 8 }}>Order {order.order?.id} · {order.payment?.status || order.order?.payment_status || "pending"} · {money(order.order?.amount_due_kes)}</p>}
        </aside>
      </div>
      <style jsx>{`
        .quantity-control{display:flex;align-items:center;gap:12px}
        .quantity-control button,.geo-button{display:flex;align-items:center;justify-content:center;gap:8px}
        .quantity-control button{border:1px solid #dbeafe;background:white;color:#0f294a;border-radius:50%;width:32px;height:32px;cursor:pointer}
        .quantity-control button:disabled{opacity:.4}
        .payment-choice{display:flex;align-items:center;gap:8px;font-size:13px;margin:9px 0}
        .form-label{font-size:13px;font-weight:700}
        @media(max-width:850px){section{grid-column:span 2}.grid-3{grid-template-columns:1fr}}
      `}</style>
    </main>
  );
}
