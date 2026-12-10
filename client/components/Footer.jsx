"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { MapPin, Mail, ShoppingBag } from "lucide-react";

export default function Footer() {
  const pathname = usePathname();
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return null;

  return (
    <footer className="bg-ocean text-cream" style={{ marginTop: "4rem" }}>
      <div className="max-w-5 grid footer-content">
        <div>
          <Link href="/" className="footer-brand" aria-label="Vibrantcalmness home">
            <Image src={`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/vibrantcalmnesslogo.jpg`} alt="Vibrantcalmness" width={52} height={52} />
          </Link>
        </div>
        <div className="f-mono text-cream-90" style={{ fontSize: 12, lineHeight: 1.8, textTransform: "uppercase" }}>
          <p style={{ display: "flex", gap: 7, alignItems: "center" }}><Mail size={13} aria-hidden="true" /> bookings@vibrantcalmness.ke</p>
          <p style={{ display: "flex", gap: 7, alignItems: "center" }}><MapPin size={13} aria-hidden="true" /> Kenya</p>
        </div>
        <div className="f-mono" style={{ fontSize: 12, textTransform: "uppercase" }}>
          <Link href="/marketplace" className="text-white" style={{ textDecoration: "underline", display: "flex", alignItems: "center", gap: 7 }}>
            <ShoppingBag size={14} aria-hidden="true" /> Explore the marketplace
          </Link>
        </div>
      </div>
    </footer>
  );
}
