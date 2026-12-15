"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Compass,
  Home,
  Mail,
  MapPin,
  Menu,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import HomeIconFolder from "./HomeIconFolder.jsx";
import ThemeToggle from "./ThemeToggle.jsx";

const exploreLinks = [
  { href: "/destinations", label: "Destinations", Icon: MapPin },
  { href: "/experiences", label: "Experiences", Icon: Compass },
  { href: "/contact", label: "Contact", Icon: Mail },
  { href: "/admin", label: "Admin", Icon: ShieldCheck },
];

export default function Nav() {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [siteQuery, setSiteQuery] = useState("");
  const lastPath = useRef(pathname);
  const hasPreviousRoute = useRef(false);

  useEffect(() => {
    if (lastPath.current !== pathname) hasPreviousRoute.current = true;
    lastPath.current = pathname;
    setMenuOpen(false);
    setSearchOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen && !searchOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        setSearchOpen(false);
      }
    };
    const previousOverflow = document.body.style.overflow;
    if (menuOpen) document.body.style.overflow = "hidden";
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [menuOpen, searchOpen]);

  const goBack = () => {
    const hasPageReferrer = /^https?:\/\//i.test(document.referrer);
    if (window.history.length > 1 && (hasPreviousRoute.current || hasPageReferrer)) router.back();
    else router.replace("/");
  };

  const submitSearch = (event) => {
    event.preventDefault();
    const query = siteQuery.trim();
    if (!query) return;
    router.push(`/search?q=${encodeURIComponent(query)}`);
    setSearchOpen(false);
  };

  if (pathname === "/admin" || pathname.startsWith("/admin/")) return null;

  const linkClass = (href) => pathname === href ? "is-current" : "";

  return (
    <header className="site-header">
      <div className="site-nav">
        <Link href="/" className="brand-group" aria-label="Vibrantcalmness home">
          <Image src={`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/vibrantcalmnesslogo.jpg`} alt="Vibrantcalmness" width={52} height={52} priority />
          <span>Vibrantcalmness</span>
        </Link>

        <div className="header-controls">
          {pathname !== "/" && <button type="button" className="header-action back-action" onClick={goBack} aria-label="Go back" title="Go back">
            <ArrowLeft size={18} aria-hidden="true" />
            <span>Back</span>
          </button>}
          <button type="button" className="header-action search-toggle" aria-label="Search all site content"
            aria-expanded={searchOpen} aria-controls="site-search-form" onClick={() => {
              setMenuOpen(false);
              setSearchOpen((open) => !open);
            }}>
            <Search size={18} aria-hidden="true" />
            <span>Search</span>
          </button>
          <ThemeToggle className="header-action theme-toggle" />
          <HomeIconFolder />
          <button
            type="button"
            className="header-action sidebar-toggle"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-controls="explore-sidebar"
            onClick={() => {
              setSearchOpen(false);
              setMenuOpen((open) => !open);
            }}
          >
            <Menu size={20} aria-hidden="true" />
          </button>
        </div>
      </div>

      {searchOpen && <form id="site-search-form" className="site-search-form" role="search" onSubmit={submitSearch}>
        <label className="sr-only" htmlFor="site-search-query">Search all site content</label>
        <input id="site-search-query" type="search" maxLength={120} value={siteQuery} autoFocus
          onChange={(event) => setSiteQuery(event.target.value)}
          placeholder="Search stays, tours, items, destinations…" />
        <button type="submit" className="site-search-submit" disabled={!siteQuery.trim()}>
          <Search size={17} aria-hidden="true" />Search
        </button>
      </form>}

      <button
        type="button"
        className={`sidebar-scrim ${menuOpen ? "is-visible" : ""}`}
        aria-label="Close menu"
        tabIndex={menuOpen ? 0 : -1}
        onClick={() => setMenuOpen(false)}
      />
      <aside
        id="explore-sidebar"
        className={`explore-sidebar ${menuOpen ? "is-open" : ""}`}
        aria-label="Navigation menu"
        aria-hidden={!menuOpen}
      >
        <div className="sidebar-heading">
          <button type="button" className="sidebar-close" onClick={() => setMenuOpen(false)} aria-label="Close menu">
            <X size={19} aria-hidden="true" />
          </button>
        </div>
        <nav className="sidebar-links" aria-label="Navigation links">
          <Link href="/" className={`sidebar-link ${linkClass("/")}`} onClick={() => setMenuOpen(false)}>
            <Home size={18} aria-hidden="true" />
            <span>Home</span>
          </Link>
          {exploreLinks.map(({ href, label, Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname === href ? "page" : undefined}
              className={`sidebar-link ${linkClass(href)}`}
              onClick={() => setMenuOpen(false)}
            >
              <Icon size={18} aria-hidden="true" />
              <span>{label}</span>
            </Link>
          ))}
        </nav>
      </aside>
    </header>
  );
}
