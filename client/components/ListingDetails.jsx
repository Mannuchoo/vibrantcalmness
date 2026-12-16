"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, BedDouble, Clock3, Compass, Image as ImageIcon, MapPin, Send, Star, Users, X } from "lucide-react";
import { api, currency, mediaUrl } from "../lib/api.js";
import { destinationSlugForLocation } from "../lib/destinations.js";
import { useCart } from "../lib/cartContext.jsx";

function ReviewStars({ rating, onChange }) {
  const stars = Array.from({ length: 5 }, (_, index) => index + 1);
  if (onChange) {
    return (
      <div className="listing-review-stars" role="radiogroup" aria-label="Your rating">
        {stars.map((value) => (
          <button type="button" key={value} role="radio" aria-checked={rating === value}
            aria-label={`Rate ${value} out of 5`} onClick={() => onChange(value)}>
            <Star size={22} fill={value <= rating ? "currentColor" : "none"} aria-hidden="true" />
          </button>
        ))}
      </div>
    );
  }
  return (
    <span className="listing-review-stars listing-review-stars-readonly" role="img" aria-label={`${rating} out of 5 stars`}>
      {stars.map((value) => <Star key={value} size={15} fill={value <= rating ? "currentColor" : "none"} aria-hidden="true" />)}
    </span>
  );
}

export default function ListingDetails({ itemType, itemId }) {
  const { items: cartItems, addToCart, removeFromCart } = useCart();
  const [item, setItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [viewerOpen, setViewerOpen] = useState(false);
  const [activePhoto, setActivePhoto] = useState(0);
  const viewerTrack = useRef(null);
  const [reviews, setReviews] = useState([]);
  const [reviewSummary, setReviewSummary] = useState({ averageRating: 0, reviewCount: 0 });
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [reviewerName, setReviewerName] = useState("");
  const [reviewComment, setReviewComment] = useState("");
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const [reviewNotice, setReviewNotice] = useState("");
  const [pairedExperiences, setPairedExperiences] = useState([]);
  const [pairedExperiencesError, setPairedExperiencesError] = useState("");
  const [pairedDate, setPairedDate] = useState(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return new Date(tomorrow.getTime() - tomorrow.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  });
  const [pairedSlots, setPairedSlots] = useState({});

  useEffect(() => {
    let active = true;
    setItem(null);
    setError("");
    setLoading(true);

    const fetchListing = itemType === "property"
      ? api.getProperty(itemId)
      : itemType === "tour"
        ? api.getTour(itemId)
        : Promise.reject(new Error("This listing type is not supported."));

    fetchListing
      .then((listing) => {
        if (active) setItem(listing);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || "Could not load this listing.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [itemType, itemId]);

  useEffect(() => {
    if (itemType !== "property" || !item) {
      setPairedExperiences([]);
      setPairedExperiencesError("");
      return undefined;
    }
    const destination = item.destination_slug || destinationSlugForLocation(item.location);
    if (!destination) {
      setPairedExperiences([]);
      setPairedExperiencesError("");
      return undefined;
    }
    let active = true;
    setPairedExperiences([]);
    setPairedExperiencesError("");
    api.getPairedExperiences(item.id)
      .then((items) => {
        if (active) {
          setPairedExperiences(items.slice(0, 2));
          setPairedSlots(Object.fromEntries(items.slice(0, 2).map((activity) => [
            `${activity.item_type}:${activity.id}`,
            activity.time_slots?.[0] || "",
          ])));
        }
      })
      .catch(() => {
        if (active) setPairedExperiencesError("Related local experiences could not be loaded.");
      });
    return () => { active = false; };
  }, [itemType, item]);

  useEffect(() => {
    let active = true;
    setReviews([]);
    setReviewSummary({ averageRating: 0, reviewCount: 0 });
    setReviewsLoading(true);
    setReviewError("");
    api.getReviews(itemType, itemId)
      .then((result) => {
        if (!active) return;
        setReviews(result.reviews);
        setReviewSummary({
          averageRating: result.averageRating,
          reviewCount: result.reviewCount,
        });
      })
      .catch((requestError) => {
        if (active) setReviewError(requestError.message || "Could not load reviews.");
      })
      .finally(() => {
        if (active) setReviewsLoading(false);
      });
    return () => { active = false; };
  }, [itemType, itemId]);

  const uploadedPhotos = Array.isArray(item?.photos)
    ? item.photos.filter((photo) => photo.url)
    : [];
  const photos = uploadedPhotos.length > 0
    ? uploadedPhotos.map((photo) => ({
        url: mediaUrl(photo.url),
        alt: photo.alt || item.name,
      }))
    : item?.image_url
      ? [{ url: mediaUrl(item.image_url), alt: item.name }]
      : [];

  useEffect(() => {
    if (!viewerOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setViewerOpen(false);
      if (event.key === "ArrowRight") scrollToPhoto(activePhoto + 1);
      if (event.key === "ArrowLeft") scrollToPhoto(activePhoto - 1);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [viewerOpen, activePhoto]);

  const scrollToPhoto = (index) => {
    const nextIndex = Math.max(0, Math.min(index, photos.length - 1));
    setActivePhoto(nextIndex);
    viewerTrack.current?.children[nextIndex]?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
      inline: "center",
    });
  };

  const updateActivePhoto = () => {
    const track = viewerTrack.current;
    if (!track) return;
    const center = track.getBoundingClientRect().left + track.clientWidth / 2;
    const slides = Array.from(track.children);
    const closestIndex = slides.reduce((closest, slide, index) => {
      const currentDistance = Math.abs(slide.getBoundingClientRect().left + slide.clientWidth / 2 - center);
      const closestDistance = Math.abs(
        slides[closest].getBoundingClientRect().left + slides[closest].clientWidth / 2 - center
      );
      return currentDistance < closestDistance ? index : closest;
    }, 0);
    setActivePhoto(closestIndex);
  };

  const submitReview = async (event) => {
    event.preventDefault();
    setReviewError("");
    setReviewNotice("");
    setReviewSubmitting(true);
    try {
      const newReview = await api.addReview({
        itemType,
        itemId,
        reviewerName,
        rating: reviewRating,
        comment: reviewComment,
      });
      setReviews((current) => [newReview, ...current].slice(0, 100));
      setReviewSummary((current) => {
        const reviewCount = current.reviewCount + 1;
        return {
          reviewCount,
          averageRating: ((current.averageRating * current.reviewCount) + newReview.rating) / reviewCount,
        };
      });
      setReviewComment("");
      setReviewRating(5);
      setReviewNotice("Thanks for sharing your review.");
    } catch (requestError) {
      setReviewError(requestError.message || "Could not submit your review.");
    } finally {
      setReviewSubmitting(false);
    }
  };

  const isProperty = itemType === "property";
  const DetailIcon = isProperty ? BedDouble : Compass;
  const bookingHref = `/book?property=${encodeURIComponent(itemId)}`;
  const activityHref = `/search?q=${encodeURIComponent(item?.name || "")}`;

  return (
    <main className="listing-detail-page">
      <div className="listing-detail-wrap">
        <Link href="/" className="listing-detail-back"><ArrowLeft size={17} aria-hidden="true" />Back to explore</Link>
        {loading && <p className="f-mono listing-detail-status" role="status">Loading listing details…</p>}
        {error && <p className="listing-detail-error" role="alert">{error}</p>}

        {item && (
          <article className="listing-detail">
            <header className="listing-detail-heading">
              <span className="listing-detail-category"><DetailIcon size={15} aria-hidden="true" />{isProperty ? "Stay" : "Activity"}</span>
              <h1 className="f-display">{item.name}</h1>
              <p className="listing-detail-location"><MapPin size={16} aria-hidden="true" />{item.location}</p>
            </header>

            {photos.length > 0 ? (
              <section className="listing-detail-photos" aria-label="Listing photos">
                <div className="listing-detail-photo-track">
                  {photos.map((photo, index) => (
                    <button
                      type="button"
                      className="listing-detail-photo"
                      key={`${photo.url}-${index}`}
                      onClick={() => {
                        setActivePhoto(index);
                        setViewerOpen(true);
                      }}
                      aria-label={`View photo ${index + 1} of ${photos.length}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={photo.url} alt={photo.alt} loading={index === 0 ? "eager" : "lazy"} />
                    </button>
                  ))}
                </div>
                <p className="listing-detail-photo-hint">Swipe or select a photo to view.</p>
              </section>
            ) : (
              <div className="listing-detail-placeholder" aria-label={`Photos for ${item.name} coming soon`}>
                <ImageIcon size={30} aria-hidden="true" />
                <span>Coming soon</span>
              </div>
            )}

            <div className="listing-detail-content">
              <section className="listing-detail-description">
                <h2 className="f-display">Details</h2>
                <p>{item.blurb}</p>
                {item.type && <span className="listing-detail-type">{item.type}</span>}
              </section>

              <aside className="listing-detail-booking">
                <strong className="listing-detail-price">{currency(item.price)}{isProperty ? " / night" : " / person"}</strong>
                {item.duration && <p className="listing-detail-fact"><Clock3 size={16} aria-hidden="true" />{item.duration}</p>}
                {item.bedrooms != null && <p className="listing-detail-fact"><BedDouble size={16} aria-hidden="true" />{item.bedrooms} bedrooms</p>}
                {item.capacity != null && <p className="listing-detail-fact"><Users size={16} aria-hidden="true" />Up to {item.capacity} guests</p>}
                <Link className="listing-detail-action" href={isProperty ? bookingHref : activityHref}>
                  {isProperty ? "Request to book" : "Explore activity"}<ArrowRight size={17} aria-hidden="true" />
                </Link>
              </aside>
            </div>

            {isProperty && (pairedExperiences.length > 0 || pairedExperiencesError) && (
              <section className="paired-experiences" aria-labelledby="paired-experiences-title">
                <div className="listing-reviews-heading">
                  <div>
                    <h2 id="paired-experiences-title" className="f-display">Pair Your Stay With a Local Experience</h2>
                  </div>
                </div>
                {pairedExperiencesError && <p className="listing-review-error" role="status">{pairedExperiencesError}</p>}
                <div className="paired-experiences-date">
                  <label htmlFor="paired-experience-date">Choose an experience date</label>
                  <input id="paired-experience-date" type="date" min={new Date().toISOString().slice(0, 10)}
                    value={pairedDate} onChange={(event) => setPairedDate(event.target.value)} />
                </div>
                <div className="grid grid-3">
                  {pairedExperiences.map((experience) => {
                    const cartType = experience.item_type;
                    const cartItem = cartItems.find((cartEntry) =>
                      cartEntry.itemType === cartType && String(cartEntry.itemId) === String(experience.id) &&
                      cartEntry.dateFrom === pairedDate
                    );
                    const price = Number(experience.price_kes);
                    return (
                      <article key={`${cartType}:${experience.id}`} className="card paired-experience-card">
                        <span className="pill pill-royal">{experience.label}</span>
                        <h3 className="f-display">{experience.title}</h3>
                        <p>{experience.summary}</p>
                        <strong className="f-mono">{currency(price)}{cartType === "experience" ? " / person" : " / session"}</strong>
                        <label htmlFor={`paired-slot-${cartType}-${experience.id}`}>Preferred time</label>
                        <select id={`paired-slot-${cartType}-${experience.id}`} className="field"
                          value={pairedSlots[`${cartType}:${experience.id}`] || ""}
                          onChange={(event) => setPairedSlots((current) => ({
                            ...current, [`${cartType}:${experience.id}`]: event.target.value,
                          }))}>
                          {(experience.time_slots || []).map((slot) => <option key={slot} value={slot}>{slot}</option>)}
                        </select>
                        <button type="button" className={`paired-experience-action${cartItem ? " added" : ""}`}
                          disabled={!pairedDate || !pairedSlots[`${cartType}:${experience.id}`]}
                          onClick={() => {
                            if (cartItem) {
                              removeFromCart(cartItem.uid);
                              return;
                            }
                            const nextDate = new Date(`${pairedDate}T00:00:00`);
                            nextDate.setDate(nextDate.getDate() + 1);
                            const dateTo = new Date(nextDate.getTime() - nextDate.getTimezoneOffset() * 60000)
                              .toISOString().slice(0, 10);
                            addToCart({
                              itemType: cartType,
                              itemId: String(experience.id),
                              name: experience.title,
                              location: item.location,
                              type: experience.label,
                              price,
                              dateFrom: pairedDate,
                              dateTo,
                              guests: 1,
                              nights: 0,
                              timeSlot: pairedSlots[`${cartType}:${experience.id}`],
                            });
                          }}>
                          {cartItem ? "Added to Trip · Remove" : "Add to Trip"}
                        </button>
                      </article>
                    );
                  })}
                </div>
                <p className="paired-experiences-note">Your trip total updates in the cart. Amounts up to KES 500 are due in full; larger totals use a 50% deposit.</p>
              </section>
            )}

            <section className="listing-reviews" aria-labelledby="listing-reviews-title">
              <div className="listing-reviews-heading">
                <div>
                  <h2 id="listing-reviews-title" className="f-display">Reviews</h2>
                </div>
                <div className="listing-review-summary" aria-label={`${reviewSummary.averageRating.toFixed(1)} out of 5 from ${reviewSummary.reviewCount} reviews`}>
                  <strong>{reviewSummary.averageRating.toFixed(1)}</strong>
                  <ReviewStars rating={Math.round(reviewSummary.averageRating)} />
                  <span>{reviewSummary.reviewCount} {reviewSummary.reviewCount === 1 ? "review" : "reviews"}</span>
                </div>
              </div>

              <form className="listing-review-form" onSubmit={submitReview}>
                <h3 className="f-display">Write a review</h3>
                <label htmlFor="reviewer-name">Your name</label>
                <input id="reviewer-name" className="field" value={reviewerName} maxLength={80}
                  onChange={(event) => setReviewerName(event.target.value)} required />
                <fieldset className="listing-rating-field">
                  <legend>Your rating</legend>
                  <ReviewStars rating={reviewRating} onChange={setReviewRating} />
                </fieldset>
                <label htmlFor="review-comment">Comment</label>
                <textarea id="review-comment" className="field" rows={4} maxLength={1200}
                  value={reviewComment} onChange={(event) => setReviewComment(event.target.value)} required />
                <span className="listing-review-count">{reviewComment.length}/1200</span>
                {reviewError && <p className="listing-review-error" role="alert">{reviewError}</p>}
                {reviewNotice && <p className="listing-review-notice" role="status">{reviewNotice}</p>}
                <button className="listing-review-submit" type="submit" disabled={reviewSubmitting}>
                  <Send size={16} aria-hidden="true" />
                  {reviewSubmitting ? "Posting…" : "Post review"}
                </button>
              </form>

              <div className="listing-review-list" aria-label="User reviews">
                {reviewsLoading && <p className="listing-detail-status" role="status">Loading reviews…</p>}
                {!reviewsLoading && reviewError && reviews.length === 0 && (
                  <p className="listing-review-error" role="status">Reviews are temporarily unavailable.</p>
                )}
                {!reviewsLoading && !reviewError && reviews.length === 0 && (
                  <p className="listing-review-empty">No reviews yet.</p>
                )}
                {reviews.map((review) => (
                  <article className="listing-review-card" key={review.id}>
                    <div className="listing-review-card-heading">
                      <strong>{review.reviewer_name}</strong>
                      <time dateTime={review.created_at}>{new Date(review.created_at).toLocaleDateString()}</time>
                    </div>
                    <ReviewStars rating={review.rating} />
                    <p>{review.comment}</p>
                  </article>
                ))}
              </div>
            </section>
          </article>
        )}
      </div>

      {viewerOpen && photos.length > 0 && (
        <div
          className="home-gallery-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={`Photo gallery for ${item?.name}`}
          onClick={(event) => {
            if (event.target === event.currentTarget) setViewerOpen(false);
          }}
        >
          <div className="home-gallery-panel">
            <div className="home-gallery-header">
              <div>
                <p className="f-mono">Photo gallery</p>
                <h2 className="f-display">{item?.name}</h2>
              </div>
              <button type="button" className="home-gallery-close" aria-label="Close photo gallery" onClick={() => setViewerOpen(false)}>
                <X size={21} aria-hidden="true" />
              </button>
            </div>
            <div className="home-gallery-track" ref={viewerTrack} onScroll={updateActivePhoto}>
              {photos.map((photo, index) => (
                <figure className="home-gallery-slide" key={`${photo.url}-${index}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo.url} alt={photo.alt || `${item?.name}, photo ${index + 1}`} loading={index === activePhoto ? "eager" : "lazy"} />
                  <figcaption>{photo.alt || `${item?.name} · ${index + 1} of ${photos.length}`}</figcaption>
                </figure>
              ))}
            </div>
            <div className="home-gallery-controls">
              <button type="button" className="home-gallery-arrow" aria-label="Previous photo"
                onClick={() => scrollToPhoto(activePhoto - 1)} disabled={activePhoto === 0}>
                <ArrowLeft size={18} aria-hidden="true" />Previous
              </button>
              <span aria-live="polite">{activePhoto + 1} / {photos.length}</span>
              <button type="button" className="home-gallery-arrow" aria-label="Next photo"
                onClick={() => scrollToPhoto(activePhoto + 1)} disabled={activePhoto === photos.length - 1}>
                Next<ArrowRight size={18} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
