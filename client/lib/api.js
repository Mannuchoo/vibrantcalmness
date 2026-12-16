const CONFIGURED_API_URL = process.env.NEXT_PUBLIC_API_URL ||
  (process.env.NODE_ENV === "development" ? "http://localhost:4000/api" : "");

const API_NOT_CONFIGURED_MESSAGE =
  "The backend API is not connected to this preview yet. Deploy the backend and set NEXT_PUBLIC_API_URL.";

function isLoopback(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  return host === "localhost" || host.endsWith(".localhost") || host === "::1" || /^127\./.test(host);
}

export function apiBaseUrl() {
  if (!CONFIGURED_API_URL) return "";
  if (typeof window === "undefined") return CONFIGURED_API_URL;
  const configured = new URL(CONFIGURED_API_URL, window.location.origin);
  if (!isLoopback(configured.hostname) || isLoopback(window.location.hostname)) {
    return configured.toString().replace(/\/$/, "");
  }
  return `${window.location.protocol}//${window.location.hostname}:${configured.port || "4000"}${configured.pathname.replace(/\/$/, "")}`;
}

function qs(obj) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null || v === "") continue;
    if (Array.isArray(v)) v.forEach((x) => x != null && params.append(k, String(x)));
    else params.append(k, String(v));
  }
  const s = params.toString();
  return s ? `?${s}` : "";
}

async function request(path, options = {}) {
  const baseUrl = apiBaseUrl();
  if (!baseUrl) throw new Error(API_NOT_CONFIGURED_MESSAGE);
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
  });
  const isJson = res.headers.get("content-type")?.includes("application/json");
  const body = isJson ? await res.json() : null;
  if (!res.ok) {
    const err = new Error(body?.error || "Request failed");
    err.status = res.status;
    err.body = body;
    throw err;
  }
  return body;
}

export { qs };

export const mediaUrl = (url) => {
  if (typeof url !== "string" || !url.trim()) return "";
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  const baseUrl = apiBaseUrl();
  if (!baseUrl) return "";
  const origin = new URL(baseUrl, typeof window === "undefined" ? "http://localhost:3000" : window.location.origin).origin;
  return `${origin}${url.startsWith("/") ? "" : "/"}${url}`;
};

export const api = {
  adminLogin: (email, password) =>
    request("/auth/admin/login", { method: "POST", body: JSON.stringify({ email, password }) }),

  // --- existing / properties ---
  getProperties: (location, destination, vibe) =>
    request(`/properties${qs({ location: location && location !== "all" ? location : null, destination, vibe })}`, { cache: "no-store" }),
  getProperty: (id) => request(`/properties/${encodeURIComponent(id)}`, { cache: "no-store" }),
  getPairedExperiences: (id) =>
    request(`/properties/${encodeURIComponent(id)}/paired-experiences`, { cache: "no-store" }),
  getDestinations: () => request("/destinations", { cache: "no-store" }),
  getDestination: (slug, vibe) => request(`/destinations/${encodeURIComponent(slug)}${qs({ vibe })}`, { cache: "no-store" }),
  getExperiences: (filters = {}) => request(`/experiences${qs(filters)}`, { cache: "no-store" }),
  getExperience: (slug, date) =>
    request(`/experiences/${encodeURIComponent(slug)}${qs({ date })}`, { cache: "no-store" }),
  getPhotographyPackages: (audience, destination, vibe) =>
    request(`/photography${qs({ audience, destination, vibe })}`, { cache: "no-store" }),
  getPhotographyPortfolio: (visitorId) =>
    request(`/photography/portfolio${qs({ visitorId })}`, { cache: "no-store" }),
  viewPhotographyPhoto: (photoId, visitorId) =>
    request(`/photography/portfolio/${encodeURIComponent(photoId)}/view`, {
      method: "POST",
      body: JSON.stringify({ visitorId }),
    }),
  likePhotographyPhoto: (photoId, visitorId) =>
    request(`/photography/portfolio/${encodeURIComponent(photoId)}/like`, {
      method: "POST",
      body: JSON.stringify({ visitorId }),
    }),
  bookPhotography: (booking) =>
    request("/photography/book", { method: "POST", body: JSON.stringify(booking) }),

  // --- Module 1: dual-search & filtering (availability index) ---
  search: (filters) => request(`/search${qs(filters)}`),
  siteSearch: (q) => request(`/search/site${qs({ q })}`),
  getTours: (location, destination) =>
    request(`/tours${qs({ location, destination })}`, { cache: "no-store" }),
  getTourActivities: () => request("/tours/activities"),
  getTour: (id) => request(`/tours/${encodeURIComponent(id)}`, { cache: "no-store" }),
  getReviews: (itemType, itemId) =>
    request(`/reviews${qs({ itemType, itemId })}`, { cache: "no-store" }),
  addReview: (review) =>
    request("/reviews", { method: "POST", body: JSON.stringify(review) }),

  // --- Module 2: cart + inventory locks ---
  lockInventory: (sessionId, items) =>
    request("/locks", { method: "POST", body: JSON.stringify({ sessionId, items }) }),
  releaseLocks: (sessionId) =>
    request("/locks/release", { method: "POST", body: JSON.stringify({ sessionId }) }),
  getLocks: (sessionId) => request(`/locks/${sessionId}`),
  checkout: (data) => request("/cart/checkout", { method: "POST", body: JSON.stringify(data) }),

  // --- Public legacy single-property booking request ---
  createBooking: (data) => request("/bookings", { method: "POST", body: JSON.stringify(data) }),

  // --- Module 3: vendor multi-tenant portal ---
  vendorHeaders: (token) => ({ "x-vendor-token": token || "" }),
  getVendorProfile: (token) => request("/vendor/profile", { headers: api.vendorHeaders(token) }),
  getVendorListings: (token) => request("/vendor/listings", { headers: api.vendorHeaders(token) }),
  getVendorMedia: (token, itemType, itemId) =>
    request(`/vendor/media/${itemType}/${itemId}`, { headers: api.vendorHeaders(token) }),
  addVendorMedia: (token, { itemType, itemId, url, alt }) =>
    request("/vendor/media", { method: "POST", headers: api.vendorHeaders(token), body: JSON.stringify({ itemType, itemId, url, alt }) }),
  deleteVendorMedia: (token, id) =>
    request(`/vendor/media/${id}`, { method: "DELETE", headers: api.vendorHeaders(token) }),
  blockDates: (token, { itemType, itemId, startDate, endDate, reason }) =>
    request("/vendor/availability/block", { method: "POST", headers: api.vendorHeaders(token), body: JSON.stringify({ itemType, itemId, startDate, endDate, reason }) }),
  unblockDates: (token, id) =>
    request(`/vendor/availability/block/${id}`, { method: "DELETE", headers: api.vendorHeaders(token) }),
  getBlocks: (token, itemType, itemId) =>
    request(`/vendor/availability/${itemType}/${itemId}`, { headers: api.vendorHeaders(token) }),
  getVendorBookings: (token) => request("/vendor/bookings", { headers: api.vendorHeaders(token) }),
  getVendorPayouts: (token) => request("/vendor/payouts", { headers: api.vendorHeaders(token) }),
};

export const currency = (n) => `KES ${Number(n).toLocaleString()}`;

// --- date helpers for the client ---
export const addDays = (isoDate, d) => {
  const dt = new Date(isoDate);
  dt.setUTCDate(dt.getUTCDate() + d);
  return dt.toISOString().slice(0, 10);
};
export const formatDate = (iso) => new Date(iso).toLocaleDateString("en-GB", { year: "numeric", month: "short", day: "numeric" });
