"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, BedDouble, Camera, Compass, Image as ImageIcon, MapPin, X } from "lucide-react";
import { api, currency, mediaUrl } from "../lib/api.js";
import { DESTINATIONS, destinationToLocationFilter } from "../lib/destinations.js";

function getPhotos(item) {
  if (Array.isArray(item.photos) && item.photos.length > 0) {
    return item.photos
      .filter((photo) => photo.url)
      .map((photo) => ({ url: mediaUrl(photo.url), alt: photo.alt || item.name }));
  }
  return item.image_url ? [{ url: mediaUrl(item.image_url), alt: item.name }] : [];
}

function makeGalleryItems(properties, tours) {
  const listings = [
    ...properties.map((item) => ({ ...item, category: "Stay", photos: getPhotos(item) })),
    ...tours.map((item) => ({ ...item, category: "Activity", photos: getPhotos(item) })),
  ];

  const stays = properties.map((item) => ({
    key: `property-${item.id}`,
    category: "Stay",
    title: item.name,
    subtitle: item.location,
    description: item.blurb,
    action: "View",
    href: `/listing?type=property&id=${encodeURIComponent(item.id)}`,
    price: `${currency(item.price)}/night`,
    Icon: BedDouble,
    photos: getPhotos(item),
  }));

  const destinations = DESTINATIONS.map((destination) => {
    const location = destinationToLocationFilter(destination.name);
    const matchingListings = location === "all"
      ? listings
      : listings.filter((item) => item.location?.toLowerCase().includes(location.toLowerCase()));
    const photos = matchingListings.flatMap((item) => item.photos);
    return {
      key: `destination-${destination.name}`,
      category: "Destination",
      title: destination.name,
      subtitle: destination.tag,
      description: destination.copy,
      action: "Explore destination",
      href: `/stays?destination=${encodeURIComponent(destination.slug)}`,
      Icon: MapPin,
      photos,
    };
  });

  const activities = tours.map((item) => ({
    key: `tour-${item.id}`,
    category: "Activity",
    title: item.name,
    subtitle: [item.activity, item.location].filter(Boolean).join(" · "),
    description: item.blurb,
    action: "View",
    href: `/listing?type=tour&id=${encodeURIComponent(item.id)}`,
    price: `${currency(item.price)} / person`,
    Icon: Compass,
    photos: getPhotos(item),
  }));

  return [...stays, ...destinations, ...activities];
}

export default function HomeExperienceGallery() {
  const [properties, setProperties] = useState([]);
  const [tours, setTours] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [viewer, setViewer] = useState(null);
  const [activePhoto, setActivePhoto] = useState(0);
  const trackRef = useRef(null);

  useEffect(() => {
    let active = true;
    let requestId = 0;
    const loadListings = () => {
      const currentRequestId = ++requestId;
      Promise.allSettled([api.getProperties(), api.getTours()])
        .then(([propertyResult, tourResult]) => {
          if (!active || currentRequestId !== requestId) return;
          if (propertyResult.status === "fulfilled") setProperties(propertyResult.value);
          if (tourResult.status === "fulfilled") setTours(tourResult.value);
          if (propertyResult.status === "rejected" || tourResult.status === "rejected") {
            setError("Some live listings could not be loaded. Please try again later.");
          } else {
            setError("");
          }
        })
        .finally(() => {
          if (active && currentRequestId === requestId) setLoading(false);
        });
    };

    const reloadWhenVisible = () => {
      if (document.visibilityState === "visible") loadListings();
    };
    loadListings();
    window.addEventListener("focus", loadListings);
    document.addEventListener("visibilitychange", reloadWhenVisible);

    return () => {
      active = false;
      window.removeEventListener("focus", loadListings);
      document.removeEventListener("visibilitychange", reloadWhenVisible);
    };
  }, []);

  const items = useMemo(() => makeGalleryItems(properties, tours), [properties, tours]);

  useEffect(() => {
    if (!viewer) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setViewer(null);
      if (event.key === "ArrowRight") scrollToPhoto(activePhoto + 1);
      if (event.key === "ArrowLeft") scrollToPhoto(activePhoto - 1);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [viewer, activePhoto]);

  const scrollToPhoto = (index) => {
    if (!viewer?.photos.length) return;
    const nextIndex = Math.max(0, Math.min(index, viewer.photos.length - 1));
    setActivePhoto(nextIndex);
    trackRef.current?.children[nextIndex]?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
      inline: "center",
    });
  };

  const openViewer = (item) => {
    if (item.photos.length === 0) return;
    setActivePhoto(0);
    setViewer({ title: item.title, photos: item.photos });
  };

  const updateActivePhoto = () => {
    const track = trackRef.current;
    if (!track) return;
    const slides = Array.from(track.children);
    const center = track.getBoundingClientRect().left + track.clientWidth / 2;
    const closestIndex = slides.reduce((closest, slide, index) => {
      const slideCenter = slide.getBoundingClientRect().left + slide.clientWidth / 2;
      return Math.abs(slideCenter - center) < Math.abs(
        slides[closest].getBoundingClientRect().left + slides[closest].clientWidth / 2 - center
      ) ? index : closest;
    }, 0);
    setActivePhoto(closestIndex);
  };

  return (
    <section className="max-w-5 home-showcase" aria-labelledby="home-showcase-title">
      <div className="home-section-heading">
        <div>
          <p className="f-mono text-ocean home-section-eyebrow">Stay · explore · experience</p>
          <h2 id="home-showcase-title" className="f-display text-ink">Find your next moment</h2>
        </div>
        <p>Browse stays, destinations and local activities.</p>
      </div>

      {loading && <p className="f-mono home-showcase-status" role="status">Loading stays and activities…</p>}
      {error && <p className="home-showcase-error" role="status">{error}</p>}

      {!loading && items.length === 0 && (
        <p className="home-showcase-status">No stays or activities are available yet.</p>
      )}

      <div className="home-showcase-grid">
        {items.map((item) => {
          const Icon = item.Icon;
          const cover = item.photos[0];
          return (
            <article className="home-showcase-card" key={item.key}>
              {cover ? (
                <button
                  type="button"
                  className="home-showcase-image-button"
                  onClick={() => openViewer(item)}
                  aria-label={`View ${item.photos.length} ${item.photos.length === 1 ? "photo" : "photos"} of ${item.title}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={cover.url} alt={cover.alt || item.title} loading="lazy" decoding="async" />
                  <span className="home-showcase-photo-count"><Camera size={14} aria-hidden="true" />{item.photos.length}</span>
                </button>
              ) : (
                <div className="home-showcase-placeholder" aria-label={`No photos available for ${item.title}`}>
                  <ImageIcon size={28} aria-hidden="true" />
                  <span>Coming soon</span>
                </div>
              )}
              <div className="home-showcase-copy">
                <div className="home-showcase-meta">
                  <span className="home-showcase-category"><Icon size={14} aria-hidden="true" />{item.category}</span>
                  {item.price && <span className="home-showcase-price">{item.price}</span>}
                </div>
                <h3 className="f-display">{item.title}</h3>
                {item.subtitle && <p className="home-showcase-subtitle">{item.subtitle}</p>}
                {item.description && <p className="home-showcase-description">{item.description}</p>}
                <Link className="home-showcase-link" href={item.href}>
                  {item.action}<ArrowRight size={15} aria-hidden="true" />
                </Link>
              </div>
            </article>
          );
        })}
      </div>

      {viewer && (
        <div
          className="home-gallery-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={`Photo gallery for ${viewer.title}`}
          onClick={(event) => {
            if (event.target === event.currentTarget) setViewer(null);
          }}
        >
          <div className="home-gallery-panel">
            <div className="home-gallery-header">
              <div>
                <p className="f-mono">Photo gallery</p>
                <h2 className="f-display">{viewer.title}</h2>
              </div>
              <button type="button" className="home-gallery-close" aria-label="Close photo gallery" onClick={() => setViewer(null)}>
                <X size={21} aria-hidden="true" />
              </button>
            </div>
            <div className="home-gallery-track" ref={trackRef} onScroll={updateActivePhoto}>
              {viewer.photos.map((photo, index) => (
                <figure className="home-gallery-slide" key={`${photo.url}-${index}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo.url} alt={photo.alt || `${viewer.title}, photo ${index + 1}`} loading={index === activePhoto ? "eager" : "lazy"} />
                  <figcaption>{photo.alt || `${viewer.title} · ${index + 1} of ${viewer.photos.length}`}</figcaption>
                </figure>
              ))}
            </div>
            <div className="home-gallery-controls">
              <button type="button" className="home-gallery-arrow" aria-label="Previous photo"
                onClick={() => scrollToPhoto(activePhoto - 1)} disabled={activePhoto === 0}>
                <ArrowLeft size={18} aria-hidden="true" />Previous
              </button>
              <span aria-live="polite">{activePhoto + 1} / {viewer.photos.length}</span>
              <button type="button" className="home-gallery-arrow" aria-label="Next photo"
                onClick={() => scrollToPhoto(activePhoto + 1)} disabled={activePhoto === viewer.photos.length - 1}>
                Next<ArrowRight size={18} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
