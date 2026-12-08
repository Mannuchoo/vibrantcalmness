import { Phone, Mail, Home as HomeIcon } from "lucide-react";

export default function Contact() {
  return (
    <div className="max-w-lg" style={{ paddingTop: 56, paddingBottom: 56 }}>
      <p className="f-mono text-ocean" style={{ fontSize: 11, textTransform: "uppercase" }}>Contact</p>
      <h1 className="f-display text-ink" style={{ fontSize: 28, margin: "8px 0 28px" }}>Get in touch</h1>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <a href="tel:0748022271" className="card" style={{ display: "flex", alignItems: "center", gap: 12, padding: 16, textDecoration: "none" }}>
          <Phone size={18} className="text-ocean" />
          <div>
            <p className="f-mono text-ink-60" style={{ fontSize: 10.5, textTransform: "uppercase" }}>Phone</p>
            <p className="text-ink" style={{ fontSize: 14, fontWeight: 600 }}>0748 022 271</p>
          </div>
        </a>
        <a href="mailto:bookings@vibrantcalmness.ke" className="card" style={{ display: "flex", alignItems: "center", gap: 12, padding: 16, textDecoration: "none" }}>
          <Mail size={18} className="text-ocean" />
          <div>
            <p className="f-mono text-ink-60" style={{ fontSize: 10.5, textTransform: "uppercase" }}>Email</p>
            <p className="text-ink" style={{ fontSize: 14, fontWeight: 600 }}>bookings@vibrantcalmness.ke</p>
          </div>
        </a>
        <div className="card" style={{ display: "flex", alignItems: "center", gap: 12, padding: 16 }}>
          <HomeIcon size={18} className="text-ocean" />
          <div>
            <p className="f-mono text-ink-60" style={{ fontSize: 10.5, textTransform: "uppercase" }}>Coverage</p>
            <p className="text-ink" style={{ fontSize: 14, fontWeight: 600 }}>Shanzu · Watamu · Diani · Mombasa–Malindi Highway</p>
          </div>
        </div>
      </div>
    </div>
  );
}
