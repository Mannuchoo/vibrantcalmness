"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  Camera,
  Compass,
  Hotel,
  MapPin,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  X,
} from "lucide-react";

const destinations = [
  { href: "/stays", label: "Stays", Icon: Hotel, tone: "tone-teal" },
  { href: "/experiences", label: "Experiences", Icon: Compass, tone: "tone-violet" },
  { href: "/destinations", label: "Destinations", Icon: MapPin, tone: "tone-blue" },
  { href: "/marketplace", label: "Marketplace", Icon: ShoppingBag, tone: "tone-amber" },
  { href: "/book", label: "Book", Icon: CalendarDays, tone: "tone-coral" },
  { href: "/cart", label: "Cart", Icon: ShoppingCart, tone: "tone-rose" },
  { href: "/admin", label: "Admin", Icon: ShieldCheck, tone: "tone-violet" },
  { href: "/photography", label: "Photography", Icon: Camera, tone: "tone-blue" },
];

export default function HomeIconFolder() {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const previousFocus = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.querySelector("button, a[href]")?.focus();
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setOpen(false);
      if (event.key !== "Tab") return;
      const focusable = panelRef.current?.querySelectorAll("a[href], button:not(:disabled)");
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", closeOnEscape);
      if (previousFocus.current?.isConnected) previousFocus.current.focus();
      else triggerRef.current?.focus();
    };
  }, [open]);

  const openFolder = () => {
    previousFocus.current = document.activeElement;
    setOpen(true);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="home-folder-trigger home-folder-trigger-nav"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Open more categories"
        onClick={openFolder}
      >
        <span className="home-folder-preview" aria-hidden="true">
          {destinations.slice(0, 4).map(({ label, Icon }, index) => (
            <span className={`home-folder-mini mini-${index}`} key={label}><Icon size={16} /></span>
          ))}
        </span>
      </button>

      {open && (
        <div
          className="home-folder-scrim"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <section
            ref={panelRef}
            className="home-folder-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="home-folder-title"
            tabIndex={-1}
          >
            <header className="home-folder-heading">
              <div>
                <p className="f-mono">Vibrantcalmness</p>
                <h2 id="home-folder-title" className="f-display">Your spaces</h2>
              </div>
              <button type="button" className="home-folder-close" aria-label="Close Icon Folder" onClick={() => setOpen(false)}>
                <X size={20} aria-hidden="true" />
              </button>
            </header>
            <nav className="home-folder-grid" aria-label="Explore Vibrantcalmness">
              {destinations.map(({ href, label, Icon, tone }) => (
                <Link
                  key={href}
                  href={href}
                  className="admin-feature-card home-folder-tile"
                  onClick={() => setOpen(false)}
                >
                  <span className={`icon-tile ${tone}`}>
                    <Icon aria-hidden="true" data-lucide={label === "Photography" ? "camera" : undefined} />
                  </span>
                  <span className="admin-feature-copy"><strong>{label}</strong></span>
                </Link>
              ))}
            </nav>
          </section>
        </div>
      )}
    </>
  );
}
