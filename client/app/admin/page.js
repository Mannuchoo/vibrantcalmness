"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BedDouble,
  CalendarCheck,
  CalendarClock,
  CalendarOff,
  Camera,
  CircleDollarSign,
  Compass,
  Image as ImageIcon,
  LocateFixed,
  LockKeyhole,
  LogOut,
  Menu,
  ScrollText,
  MapPin,
  Package,
  Pencil,
  Plus,
  Save,
  ShoppingBag,
  Tag,
  Trash2,
  Upload,
  Wallet,
  X,
} from "lucide-react";
import { api, apiBaseUrl, mediaUrl } from "../../lib/api.js";
import PhoneField from "../../components/PhoneField.jsx";
import ThemeToggle from "../../components/ThemeToggle.jsx";
import { validatePhoneNumber } from "../../src/utils/phoneValidator.js";

const ADMIN_TOKEN_KEY = "vibrantcalmness_admin_token";
const tabs = [
  { id: "overview", label: "Overview", Icon: Activity, tone: "coral", endpoint: "overview" },
  { id: "bookings", label: "Bookings", Icon: CalendarCheck, tone: "violet", endpoint: "bookings" },
  { id: "orders", label: "Orders", Icon: ShoppingBag, tone: "amber", endpoint: "orders" },
  { id: "houses", label: "Houses", Icon: BedDouble, tone: "teal", endpoint: "listings" },
  { id: "tours", label: "Tours", Icon: Compass, tone: "blue", endpoint: "listings" },
  { id: "activities", label: "Activities", Icon: Activity, tone: "coral", endpoint: "activities" },
  { id: "items", label: "Marketplace items", Icon: Tag, tone: "amber", endpoint: "listings" },
  { id: "photos", label: "Photos", Icon: ImageIcon, tone: "rose", endpoint: "media" },
  { id: "availability", label: "Availability", Icon: CalendarClock, tone: "blue", endpoint: "availability" },
  { id: "payouts", label: "Payouts", Icon: Wallet, tone: "violet", endpoint: "payouts" },
];

const metricIcons = {
  bookings: CalendarCheck,
  orders: ShoppingBag,
  listings: BedDouble,
  commodities: Package,
  vendors: BadgeCheck,
  countedBookingFundsKes: CircleDollarSign,
};

const EMPTY_HOUSE = {
  id: "",
  name: "",
  location: "",
  type: "Studio",
  price: "",
  blurb: "",
  capacity: "",
  bedrooms: "",
  latitude: "",
  longitude: "",
  houseNumber: "",
  wifiPassword: "",
  cleanerContact: "",
  chefContact: "",
  chefExtraCostNote: "",
};

const EMPTY_BOOKING = {
  propertyId: "",
  name: "",
  email: "",
  phone: "",
  checkIn: "",
  checkOut: "",
  guests: "1",
  message: "",
};

const EMPTY_TOUR = {
  id: "",
  name: "",
  location: "",
  type: "Tour Add-on",
  price: "",
  duration: "",
  activity: "",
  capacity: "",
  vendorId: "",
  blurb: "",
  latitude: "",
  longitude: "",
};

const EMPTY_ITEM = {
  id: "",
  name: "",
  category: "",
  description: "",
  priceKes: "",
  imageUrl: "",
  isActive: true,
};

const EMPTY_ACTIVITY = { id: "", name: "", description: "", isActive: true };

async function adminRequest(path, token, options = {}) {
  const baseUrl = apiBaseUrl();
  if (!baseUrl) {
    throw new Error("The admin API is unavailable until the backend is deployed and configured.");
  }
  const headers = { Authorization: `Bearer ${token}`, ...(options.headers || {}) };
  if (!(typeof FormData !== "undefined" && options.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }
  const response = await fetch(`${baseUrl}${path}`, { ...options, headers });
  const payload = response.status === 204 ? null : await response.json();
  if (!response.ok) {
    const error = new Error(payload?.error || "Admin request failed.");
    error.status = response.status;
    throw error;
  }
  return payload;
}

async function fetchAdminView(tabId, token, bookingFilter = "all") {
  const tab = tabs.find((item) => item.id === tabId);
  if (tabId === "bookings") {
    const [bookings, listings] = await Promise.all([
      adminRequest(`/admin/bookings?filter=${encodeURIComponent(bookingFilter)}`, token),
      adminRequest("/admin/listings", token),
    ]);
    return {
      bookings: bookings.bookings,
      bookingSummary: bookings.summary,
      properties: listings.properties,
    };
  }
  if (tabId === "photos") {
    const [media, listings] = await Promise.all([
      adminRequest("/admin/media", token),
      adminRequest("/admin/listings", token),
    ]);
    return { media, properties: listings.properties, tours: listings.tours };
  }
  if (tabId === "houses" || tabId === "tours") {
    const [listings, media] = await Promise.all([
      adminRequest("/admin/listings", token),
      adminRequest("/admin/media", token),
    ]);
    return { ...listings, media };
  }
  if (tabId === "items") {
    return adminRequest("/admin/listings", token);
  }
  if (tabId === "activities") {
    return adminRequest("/admin/activities", token);
  }
  return adminRequest(`/admin/${tab.endpoint}`, token);
}

function BrandMark({ compact = false }) {
  return (
    <span className={`admin-brand ${compact ? "compact" : ""}`}>
      <Image src={`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/vibrantcalmnesslogo.jpg`} alt="" width={48} height={48} priority />
      <span className="f-display">Vibrant calmness</span>
    </span>
  );
}

function SectionHeading({ Icon, children }) {
  return (
    <h2 className="section-heading f-display">
      <span className="icon-tile tone-violet"><Icon size={18} aria-hidden="true" /></span>
      {children}
    </h2>
  );
}

function EmptyState({ children }) {
  return (
    <div className="empty-state">
      <span className="icon-tile tone-teal"><Activity size={18} aria-hidden="true" /></span>
      <p>{children}</p>
    </div>
  );
}

function ListingPhotoManager({ itemType, itemId, photos, photoForm, setPhotoForm, onUpload, onDelete, busy, deletingPhotoId, onFilesChange }) {
  return (
    <section className="listing-photo-manager" aria-label={`Manage photos for ${itemType} ${itemId}`}>
      <SectionHeading Icon={ImageIcon}>Listing photos</SectionHeading>
      {photos.length === 0
        ? <p className="form-hint">No photos yet. Add images below.</p>
        : <div className="photo-grid">{photos.map((photo) => (
          <article className="photo-card" key={photo.id}>
            <img src={mediaUrl(photo.url)} alt={photo.alt || "Listing photo"} />
            <div className="photo-card-info"><strong>{photo.alt || "Listing photo"}</strong></div>
            <button type="button" className="icon-action danger-action"
              aria-label={`Remove ${photo.alt || "listing photo"}`}
              title="Remove photo" disabled={deletingPhotoId === photo.id}
              onClick={() => onDelete(photo.id)}>
              <Trash2 size={17} aria-hidden="true" />
            </button>
          </article>
        ))}</div>}
      <form className="admin-form" onSubmit={onUpload}>
        <label htmlFor="edit-photo-file">Add photos</label>
        <input id="edit-photo-file" name="photo-file" type="file"
          accept="image/jpeg,image/png,image/webp,image/avif" multiple className="field"
          onChange={onFilesChange} />
        <label htmlFor="edit-photo-caption">Caption (optional)</label>
        <input id="edit-photo-caption" className="field" value={photoForm.alt}
          onChange={(event) => setPhotoForm((current) => ({ ...current, alt: event.target.value }))} />
        <p className="form-hint">Up to 30 images per upload · JPEG, PNG, WebP or AVIF · 20 MB each.</p>
        {photoForm.files.length > 0 && <p className="form-hint" role="status">{photoForm.files.length} images selected.</p>}
        <button className="btn-ocean f-mono form-submit" disabled={busy || photoForm.files.length === 0}>
          <Upload size={17} aria-hidden="true" />
          {busy ? "Uploading…" : photoForm.files.length
            ? `Upload ${photoForm.files.length} ${photoForm.files.length === 1 ? "photo" : "photos"}`
            : "Upload photos"}
        </button>
      </form>
    </section>
  );
}

function numericValue(value) {
  return value === "" ? null : Number(value);
}

export default function Admin() {
  const [tab, setTab] = useState(null);
  const [bookingFilter, setBookingFilter] = useState("all");
  const [token, setToken] = useState("");
  const [admin, setAdmin] = useState(null);
  const [data, setData] = useState(null);
  const [authStatus, setAuthStatus] = useState("checking");
  const [email, setEmail] = useState("mme77225@gmail.com");
  const [password, setPassword] = useState("1234567");
  const [loginPending, setLoginPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [houseForm, setHouseForm] = useState(EMPTY_HOUSE);
  const [tourForm, setTourForm] = useState(EMPTY_TOUR);
  const [itemForm, setItemForm] = useState(EMPTY_ITEM);
  const [activityForm, setActivityForm] = useState(EMPTY_ACTIVITY);
  const [bookingForm, setBookingForm] = useState(EMPTY_BOOKING);
  const [bookingSchedules, setBookingSchedules] = useState({});
  const [bookingStatuses, setBookingStatuses] = useState({});
  const [bookingApprovalForms, setBookingApprovalForms] = useState({});
  const [bookingActionPending, setBookingActionPending] = useState("");
  const [photoForm, setPhotoForm] = useState({ itemType: "property", itemId: "", alt: "", files: [] });
  const [photoBusy, setPhotoBusy] = useState(false);
  const [deletingPhotoId, setDeletingPhotoId] = useState("");
  const [deletingItemId, setDeletingItemId] = useState("");
  const [geoPending, setGeoPending] = useState(false);
  const [activityLog, setActivityLog] = useState([]);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const logActivity = (message) => {
    setActivityLog((entries) => [
      { id: `${Date.now()}-${entries.length}`, message, at: new Date().toISOString() },
      ...entries,
    ].slice(0, 100));
  };

  useEffect(() => {
    if (!sidebarOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setSidebarOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [sidebarOpen]);

  useEffect(() => {
    let active = true;
    const savedToken = sessionStorage.getItem(ADMIN_TOKEN_KEY);
    if (!savedToken) {
      setAuthStatus("unauthenticated");
      return () => { active = false; };
    }

    fetchAdminView("overview", savedToken)
      .then((payload) => {
        if (!active) return;
        setToken(savedToken);
        setAuthStatus("authenticated");
      })
      .catch((requestError) => {
        if (!active) return;
        sessionStorage.removeItem(ADMIN_TOKEN_KEY);
        setAuthStatus("unauthenticated");
        if (requestError.status !== 401) setError(requestError.message);
      });

    return () => { active = false; };
  }, []);

  const load = async (activeTab, accessToken = token) => {
    setSidebarOpen(false);
    if (activeTab === "logs") {
      setError("");
      setNotice("");
      setData(null);
      setTab(activeTab);
      return;
    }
    setError("");
    setNotice("");
    setTab(activeTab);
    setData(null);
    try {
      setData(await fetchAdminView(activeTab, accessToken, bookingFilter));
    } catch (requestError) {
      setError(requestError.message);
      if (requestError.status === 401) logout();
    }
  };

  const selectBookingFilter = async (filter) => {
    setBookingFilter(filter);
    setError("");
    try {
      setData(await fetchAdminView("bookings", token, filter));
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const deleteMarketplaceItem = async (item) => {
    if (!window.confirm(`Delete "${item.name}" from the marketplace?`)) return;
    setError("");
    setNotice("");
    setDeletingItemId(item.id);
    try {
      await adminRequest(`/admin/commodities/${encodeURIComponent(item.id)}`, token, { method: "DELETE" });
      setNotice("Marketplace item deleted.");
      logActivity(`Deleted marketplace item: ${item.name}`);
      if (itemForm.id === item.id) setItemForm(EMPTY_ITEM);
      setData(await fetchAdminView("items", token));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setDeletingItemId("");
    }
  };

  const handleLogin = async (event) => {
    event.preventDefault();
    setLoginPending(true);
    setError("");
    try {
      const result = await api.adminLogin(email.trim(), password);
      sessionStorage.setItem(ADMIN_TOKEN_KEY, result.token);
      setToken(result.token);
      setAdmin(result.admin);
      setPassword("");
      setTab(null);
      setData(null);
      setAuthStatus("authenticated");
      logActivity("Signed in to admin portal");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoginPending(false);
    }
  };

  function logout() {
    logActivity("Signed out of admin portal");
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    setToken("");
    setAdmin(null);
    setData(null);
    setAuthStatus("unauthenticated");
    setError("");
    setNotice("");
  }

  const updateHouseField = (field, value) => {
    setHouseForm((current) => ({ ...current, [field]: value }));
    if (field === "cleanerContact" || field === "chefContact") setError("");
  };

  const useCurrentLocation = () => {
    setError("");
    setNotice("");
    if (!navigator.geolocation) {
      setError("Geolocation is not available in this browser.");
      return;
    }
    setGeoPending(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setHouseForm((current) => ({
          ...current,
          latitude: coords.latitude.toFixed(6),
          longitude: coords.longitude.toFixed(6),
        }));
        setGeoPending(false);
        setNotice("Map coordinates added. Enter the nearest town or area in Location.");
      },
      (geoError) => {
        setGeoPending(false);
        setError(geoError.code === geoError.PERMISSION_DENIED
          ? "Allow location access in your browser to use the current position."
          : "Could not read your current location. Try again or enter coordinates manually.");
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  const saveHouse = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    for (const contact of [houseForm.cleanerContact, houseForm.chefContact]) {
      if (!contact.trim()) continue;
      const phoneValidation = validatePhoneNumber(contact);
      if (!phoneValidation.isValid) {
        setError(phoneValidation.error);
        return;
      }
    }
    const payload = {
      name: houseForm.name.trim(),
      location: houseForm.location.trim(),
      type: houseForm.type.trim(),
      price: Number(houseForm.price),
      blurb: houseForm.blurb.trim(),
      capacity: numericValue(houseForm.capacity),
      bedrooms: numericValue(houseForm.bedrooms),
      latitude: numericValue(houseForm.latitude),
      longitude: numericValue(houseForm.longitude),
      houseNumber: houseForm.houseNumber.trim(),
      wifiPassword: houseForm.wifiPassword.trim(),
      cleanerContact: houseForm.cleanerContact.trim(),
      chefContact: houseForm.chefContact.trim(),
      chefExtraCostNote: houseForm.chefExtraCostNote.trim(),
    };
    try {
      if (houseForm.id) {
        await adminRequest(`/admin/properties/${encodeURIComponent(houseForm.id)}`, token, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setNotice("House details updated.");
        logActivity(`Updated house: ${payload.name}`);
      } else {
        await adminRequest("/admin/listings", token, {
          method: "POST",
          body: JSON.stringify({
            ...payload,
            itemType: "property",
            id: `house-${crypto.randomUUID()}`,
          }),
        });
        setNotice("House added.");
        logActivity(`Added house: ${payload.name}`);
      }
      setHouseForm(EMPTY_HOUSE);
      setData(await fetchAdminView("houses", token));
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const saveTour = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    const payload = {
      name: tourForm.name.trim(),
      location: tourForm.location.trim(),
      type: tourForm.type.trim(),
      price: Number(tourForm.price),
      blurb: tourForm.blurb.trim(),
      vendorId: tourForm.vendorId,
      duration: tourForm.duration.trim(),
      activity: tourForm.activity,
      capacity: numericValue(tourForm.capacity),
      latitude: numericValue(tourForm.latitude),
      longitude: numericValue(tourForm.longitude),
    };
    try {
      if (tourForm.id) {
        await adminRequest(`/admin/tours/${encodeURIComponent(tourForm.id)}`, token, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setNotice("Tour updated.");
        logActivity(`Updated tour: ${payload.name}`);
      } else {
        await adminRequest("/admin/listings", token, {
          method: "POST",
          body: JSON.stringify({
            ...payload,
            itemType: "tour",
            id: `tour-${crypto.randomUUID()}`,
          }),
        });
        setNotice("Tour added.");
        logActivity(`Added tour: ${payload.name}`);
      }
      setTourForm(EMPTY_TOUR);
      setData(await fetchAdminView("tours", token));
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const saveItem = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    const payload = {
      name: itemForm.name.trim(),
      category: itemForm.category.trim(),
      description: itemForm.description.trim(),
      priceKes: Number(itemForm.priceKes),
      imageUrl: itemForm.imageUrl.trim(),
      isActive: itemForm.isActive,
    };
    try {
      if (itemForm.id) {
        await adminRequest(`/admin/commodities/${encodeURIComponent(itemForm.id)}`, token, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setNotice("Marketplace item updated.");
        logActivity(`Updated marketplace item: ${payload.name}`);
      } else {
        await adminRequest("/admin/commodities", token, {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setNotice("Marketplace item added.");
        logActivity(`Added marketplace item: ${payload.name}`);
      }
      setItemForm(EMPTY_ITEM);
      setData(await fetchAdminView("items", token));
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const saveActivity = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    const payload = {
      name: activityForm.name.trim(),
      description: activityForm.description.trim(),
      isActive: activityForm.isActive,
    };
    try {
      if (activityForm.id) {
        await adminRequest(`/admin/activities/${encodeURIComponent(activityForm.id)}`, token, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setNotice("Activity category updated.");
        logActivity(`Updated activity category: ${payload.name}`);
      } else {
        await adminRequest("/admin/activities", token, {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setNotice("Activity category added.");
        logActivity(`Added activity category: ${payload.name}`);
      }
      setActivityForm(EMPTY_ACTIVITY);
      setData(await fetchAdminView("activities", token));
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const createBooking = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    if (bookingForm.phone.trim()) {
      const phoneValidation = validatePhoneNumber(bookingForm.phone);
      if (!phoneValidation.isValid) {
        setError(phoneValidation.error);
        return;
      }
    }
    try {
      await adminRequest("/admin/bookings", token, {
        method: "POST",
        body: JSON.stringify({
          ...bookingForm,
          guests: Number(bookingForm.guests),
        }),
      });
      setBookingForm(EMPTY_BOOKING);
      setNotice("Booking request created.");
      logActivity(`Created booking for ${bookingForm.name}`);
      setData(await fetchAdminView("bookings", token, bookingFilter));
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const scheduleForBooking = (booking) => bookingSchedules[booking.id] || ({
    items: (booking.items || []).map((item) => ({
      id: item.id,
      item_type: item.item_type,
      item_id: item.item_id,
      item_name: item.item_name,
      dateFrom: String(item.date_from || "").slice(0, 10),
      dateTo: String(item.date_to || "").slice(0, 10),
      timeFrom: String(item.time_from || "").slice(0, 5),
      timeTo: String(item.time_to || "").slice(0, 5),
    })),
    checkIn: String(booking.check_in || "").slice(0, 10),
    checkOut: String(booking.check_out || "").slice(0, 10),
    checkInTime: String(booking.check_in_time || "").slice(0, 5),
    checkOutTime: String(booking.check_out_time || "").slice(0, 5),
  });

  const changeBookingSchedule = (booking, field, value, itemId) => {
    setBookingSchedules((current) => {
      const schedule = current[booking.id] || scheduleForBooking(booking);
      if (itemId) {
        return {
          ...current,
          [booking.id]: {
            ...schedule,
            items: schedule.items.map((item) => item.id === itemId ? { ...item, [field]: value } : item),
          },
        };
      }
      return { ...current, [booking.id]: { ...schedule, [field]: value } };
    });
  };

  const changeBookingApproval = (bookingId, field, value) => {
    setBookingApprovalForms((current) => ({
      ...current,
      [bookingId]: {
        amountKes: "", method: "M-Pesa", reference: "", notes: "", meetingPointNote: "",
        ...current[bookingId], [field]: value,
      },
    }));
  };

  const replaceBooking = (updatedBooking) => {
    setData((current) => current && ({
      ...current,
      bookings: current.bookings.map((booking) => booking.id === updatedBooking.id ? updatedBooking : booking),
    }));
    setBookingSchedules((current) => {
      const next = { ...current };
      delete next[updatedBooking.id];
      return next;
    });
    setBookingStatuses((current) => {
      const next = { ...current };
      delete next[updatedBooking.id];
      return next;
    });
  };

  const saveBookingWorkflow = async (booking, status) => {
    setError("");
    setNotice("");
    const approvalForm = bookingApprovalForms[booking.id] || {};
    if (status === "approved" &&
        (!Number.isSafeInteger(Number(approvalForm.amountKes)) || Number(approvalForm.amountKes) < 1)) {
      setError("Enter the amount actually received before approving this booking.");
      return;
    }
    setBookingActionPending(booking.id);
    try {
      const schedule = status === "approved" || status === "confirmed" || status === "scheduled"
        ? scheduleForBooking(booking)
        : {};
      const approval = status === "approved";
      const result = await adminRequest(
        `/admin/bookings/${encodeURIComponent(booking.id)}/${approval ? "approve" : "status"}`,
        token,
        {
        method: "PATCH",
        body: JSON.stringify(approval
          ? {
            ...schedule,
            amountKes: Number(approvalForm.amountKes),
            method: approvalForm.method || "M-Pesa",
            reference: approvalForm.reference || "",
            notes: approvalForm.notes || "",
            meeting_point_note: approvalForm.meetingPointNote || "",
          }
          : { status, ...schedule }),
        }
      );
      const updatedBooking = approval ? result.booking : result;
      replaceBooking(updatedBooking);
      setData(await fetchAdminView("bookings", token, bookingFilter));
      setNotice(approval
        ? `${result.emailMessage} KES ${Number(approvalForm.amountKes).toLocaleString()} recorded as received.`
        : status === "unavailable"
          ? booking.item_type === "experience" ? "Experience booking marked unavailable." : "Booking request rejected."
          : `Request ${status.replace(/_/g, " ")}.`);
      logActivity(`Updated booking ${booking.id} to ${status}`);
      if (approval) {
        setBookingApprovalForms((current) => ({
          ...current,
          [booking.id]: { ...current[booking.id], amountKes: "", reference: "", notes: "" },
        }));
      }
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBookingActionPending("");
    }
  };

  const updateBookingWorkflow = async (event, booking) => {
    event.preventDefault();
    await saveBookingWorkflow(booking, bookingStatuses[booking.id] || booking.status);
  };

  const updatePhotoFiles = (event) => {
    const files = Array.from(event.target.files || []);
    if (files.length > 30) {
      setError("Choose no more than 30 images at a time.");
      event.target.value = "";
      setPhotoForm((current) => ({ ...current, files: [] }));
      return;
    }
    setError("");
    setPhotoForm((current) => ({ ...current, files }));
  };

  const uploadPhoto = async (event) => {
    event.preventDefault();
    if (photoForm.files.length === 0 || !photoForm.itemId) {
      setError("Choose a photo destination and at least one image first.");
      return;
    }
    setError("");
    setNotice("");
    setPhotoBusy(true);
    const formData = new FormData();
    photoForm.files.forEach((file) => formData.append("files", file));
    formData.append("itemType", photoForm.itemType);
    formData.append("itemId", photoForm.itemId);
    formData.append("alt", photoForm.alt);
    const formElement = event.currentTarget;
    const uploadedCount = photoForm.files.length;
    try {
      await adminRequest("/admin/media/upload", token, { method: "POST", body: formData });
      const fileInput = formElement.elements.namedItem("photo-file");
      if (fileInput) fileInput.value = "";
      setPhotoForm((current) => ({ ...current, alt: "", files: [] }));
      setNotice(`${uploadedCount} ${uploadedCount === 1 ? "photo" : "photos"} uploaded to the selected destination.`);
      logActivity(`Uploaded ${uploadedCount} photos for ${photoForm.itemType} ${photoForm.itemId}`);
      setData(await fetchAdminView(tab, token, bookingFilter));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setPhotoBusy(false);
    }
  };

  const deletePhoto = async (photoId) => {
    setError("");
    setNotice("");
    setDeletingPhotoId(photoId);
    try {
      await adminRequest(`/admin/media/${encodeURIComponent(photoId)}`, token, { method: "DELETE" });
      setNotice("Photo removed.");
      logActivity(`Removed photo ${photoId}`);
      setData(await fetchAdminView(tab, token, bookingFilter));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setDeletingPhotoId("");
    }
  };

  if (authStatus !== "authenticated") {
    return (
      <main className="admin-login-page">
        <ThemeToggle className="admin-theme-toggle" />
        <section className="admin-auth-screen">
          <div className="auth-copy">
            <BrandMark />
            <h1 className="f-display text-ink">Admin</h1>
          </div>
          <div className="login-panel">
            {authStatus === "checking" ? (
              <p role="status">Checking your admin session…</p>
            ) : (
              <form className="login-form" onSubmit={handleLogin}>
                <div className="login-heading">
                  <span className="icon-tile tone-violet"><LockKeyhole size={19} aria-hidden="true" /></span>
                  <div>
                    <h2 className="f-display">Admin sign in</h2>
                  </div>
                </div>
                <label htmlFor="admin-email">Email</label>
                <input id="admin-email" type="email" autoComplete="username" value={email}
                  onChange={(event) => setEmail(event.target.value)} required />
                <label htmlFor="admin-password">Password</label>
                <input id="admin-password" type="password" autoComplete="current-password" value={password}
                  onChange={(event) => setPassword(event.target.value)} required />
                {error && <p role="alert" className="admin-error">{error}</p>}
                <button className="btn-ocean f-mono login-submit" disabled={loginPending}>
                  {loginPending ? "Signing in…" : "Sign in"}
                </button>
              </form>
            )}
          </div>
        </section>
      </main>
    );
  }

  const currentTab = tabs.find((item) => item.id === tab);
  const houses = data?.properties || [];
  const photoListings = [
    { id: "airbnb-portfolio", itemType: "photography", name: "Airbnb photography gallery" },
    ...(data?.properties || []).map((item) => ({ ...item, itemType: "property" })),
    ...(data?.tours || []).map((item) => ({ ...item, itemType: "tour" })),
  ];

  return (
    <main className="admin-shell">
      {sidebarOpen && <button type="button" className="admin-sidebar-scrim" aria-label="Close admin menu"
        onClick={() => setSidebarOpen(false)} />}
      <aside className={`admin-sidebar ${sidebarOpen ? "open" : ""}`} aria-label="Admin menu"
        aria-hidden={!sidebarOpen}>
        <div className="admin-sidebar-heading">
          <BrandMark compact />
          <button type="button" className="admin-sidebar-close" aria-label="Close admin menu"
            onClick={() => setSidebarOpen(false)}><X size={20} /></button>
        </div>
        <button type="button" className={`admin-sidebar-action ${tab === "logs" ? "selected" : ""}`}
          onClick={() => load("logs")}>
          <span className="icon-tile tone-blue"><ScrollText size={19} aria-hidden="true" /></span>
          <span>Activity logs</span>
        </button>
        <button type="button" className="admin-sidebar-action admin-signout" onClick={logout}>
          <span className="icon-tile tone-rose"><LogOut size={19} aria-hidden="true" /></span>
          <span>Sign out</span>
        </button>
      </aside>

      <section className="admin-workspace">
        <div className="admin-workspace-heading">
          <div className="admin-heading-main">
            <button type="button" className="admin-menu-toggle" onClick={() => setSidebarOpen(true)}
              aria-label="Open admin menu" aria-expanded={sidebarOpen}><Menu size={21} /></button>
            <BrandMark compact />
            {tab ? (
              <div className="workspace-title-group">
                <button type="button" className="back-to-features" onClick={() => { setTab(null); setData(null); setError(""); setNotice(""); }}
                  aria-label="Back to admin features" title="Back to features"><ArrowLeft size={18} /></button>
                <div>
                  <p className="f-mono text-ocean admin-eyebrow">{tab === "logs" ? "Admin activity" : "Management"}</p>
                  <h1 id="admin-workspace-title" className="f-display">{tab === "logs" ? "Activity logs" : currentTab?.label}</h1>
                </div>
              </div>
            ) : <div className="admin-home-title">
              <h1 id="admin-workspace-title" className="f-display">Dashboard</h1>
            </div>}
          </div>
          <div className="admin-heading-actions">
            <ThemeToggle className="admin-theme-toggle" />
            {admin?.name && <span className="admin-user"><BadgeCheck size={16} aria-hidden="true" />{admin.name}</span>}
          </div>
        </div>
        {error && <p role="alert" className="admin-error">{error}</p>}
        {notice && <p role="status" className="admin-notice">{notice}</p>}

        {!tab && <nav className="admin-feature-grid" aria-label="Admin features">
          {tabs.map(({ id, label, Icon, tone }) => (
            <button type="button" key={id} className="admin-feature-card" onClick={() => load(id)}>
              <span className={`icon-tile tone-${tone}`}><Icon size={22} aria-hidden="true" /></span>
              <span className="admin-feature-copy"><strong>{label}</strong><small>Open {label.toLowerCase()}</small></span>
              <ArrowRight className="feature-card-arrow" size={17} aria-hidden="true" />
            </button>
          ))}
        </nav>}

        {tab === "logs" && <section className="admin-panel admin-log-panel" aria-label="Admin activity log">
          <SectionHeading Icon={ScrollText}>Recent activity</SectionHeading>
          {activityLog.length === 0 && <EmptyState>No activity recorded in this session.</EmptyState>}
          <div className="record-list">{activityLog.map((entry) => (
            <article className="record-card" key={entry.id}>
              <div className="record-icon tone-blue"><Activity size={18} aria-hidden="true" /></div>
              <div className="record-main"><strong>{entry.message}</strong>
                <time dateTime={entry.at}>{new Date(entry.at).toLocaleString()}</time></div>
            </article>
          ))}</div>
        </section>}

        {tab && tab !== "logs" && <section id="admin-feature-panel" className="admin-feature-panel"
          aria-labelledby="admin-workspace-title" tabIndex={0}>
          {(!data && !error) && <EmptyState>Loading {currentTab?.label.toLowerCase()}…</EmptyState>}

          {data && tab === "overview" && <div className="overview-grid">
            {Object.entries(data).map(([label, count]) => {
              const Icon = metricIcons[label] || Activity;
              return <article className="card metric" key={label}>
                <span className="metric-label"><span className="icon-tile tone-teal"><Icon size={18} aria-hidden="true" /></span>
                  {label === "countedBookingFundsKes" ? "Counted booking funds" : label}</span>
                <strong>{label === "countedBookingFundsKes" ? `KES ${Number(count).toLocaleString()}` : count}</strong>
              </article>;
            })}
          </div>}

          {data && tab === "bookings" && <div className="feature-grid">
            <section className="admin-panel">
              <SectionHeading Icon={Plus}>Create booking</SectionHeading>
              <form className="admin-form" onSubmit={createBooking}>
                <label htmlFor="booking-house">House</label>
                <select id="booking-house" className="field" value={bookingForm.propertyId}
                  onChange={(event) => setBookingForm({ ...bookingForm, propertyId: event.target.value })} required>
                  <option value="">Select a house</option>
                  {houses.map((house) => <option value={house.id} key={house.id}>{house.name} · {house.location}</option>)}
                </select>
                <label htmlFor="booking-name">Guest name</label>
                <input id="booking-name" className="field" value={bookingForm.name} required
                  onChange={(event) => setBookingForm({ ...bookingForm, name: event.target.value })} />
                <div className="form-two">
                  <div><label htmlFor="booking-email">Email</label><input id="booking-email" type="email" className="field" value={bookingForm.email}
                    onChange={(event) => setBookingForm({ ...bookingForm, email: event.target.value })} /></div>
                  <PhoneField id="booking-phone" label="Phone" value={bookingForm.phone}
                    onChange={(value) => { setBookingForm({ ...bookingForm, phone: value }); setError(""); }} />
                </div>
                <div className="form-two">
                  <div><label htmlFor="booking-check-in">Check-in</label><input id="booking-check-in" type="date" className="field" value={bookingForm.checkIn} required
                    onChange={(event) => setBookingForm({ ...bookingForm, checkIn: event.target.value })} /></div>
                  <div><label htmlFor="booking-check-out">Check-out</label><input id="booking-check-out" type="date" className="field" value={bookingForm.checkOut} required
                    onChange={(event) => setBookingForm({ ...bookingForm, checkOut: event.target.value })} /></div>
                </div>
                <label htmlFor="booking-guests">Guests</label>
                <input id="booking-guests" type="number" min="1" max="30" className="field" value={bookingForm.guests}
                  onChange={(event) => setBookingForm({ ...bookingForm, guests: event.target.value })} />
                <label htmlFor="booking-message">Notes</label>
                <textarea id="booking-message" className="field" rows="3" value={bookingForm.message}
                  onChange={(event) => setBookingForm({ ...bookingForm, message: event.target.value })} />
                <button className="btn-ocean f-mono form-submit"><CalendarCheck size={17} />Create booking</button>
              </form>
            </section>
            <section className="admin-panel">
              <SectionHeading Icon={CalendarCheck}>Booking requests</SectionHeading>
              <div className="booking-kpi-strip">
                <div><span>Pending Approvals</span><strong>{Number(data.bookingSummary?.pending_count || 0).toLocaleString()}</strong></div>
                <div><span>Approved &amp; Counted Funds (KES)</span><strong>{Number(data.bookingSummary?.counted_funds_kes || 0).toLocaleString()}</strong></div>
                <div><span>Photoshoot Add-ons</span><strong>{Number(data.bookingSummary?.photoshoot_count || 0).toLocaleString()}</strong></div>
              </div>
              <div className="booking-filter-row" role="group" aria-label="Filter booking requests">
                {[
                  ["all", "All"],
                  ["pending", "Pending Approval"],
                  ["approved", "Approved (Funds Counted)"],
                  ["photoshoot", "Photoshoot Add-ons"],
                ].map(([filter, label]) => (
                  <button type="button" key={filter}
                    className={`booking-filter-pill${bookingFilter === filter ? " active" : ""}`}
                    aria-pressed={bookingFilter === filter}
                    onClick={() => selectBookingFilter(filter)}>{label}</button>
                ))}
              </div>
              {data.bookings.length === 0 && <EmptyState>No bookings to show.</EmptyState>}
              <div className="booking-request-list">
                {data.bookings.map((booking) => {
                  const schedule = scheduleForBooking(booking);
                  const isExperienceBooking = booking.item_type === "experience";
                  const isPhotographyBooking = booking.item_type === "photography";
                  const approvalForm = {
                    amountKes: "",
                    method: "M-Pesa",
                    reference: "",
                    notes: "",
                    ...bookingApprovalForms[booking.id],
                  };
                  const totalKes = Number(booking.total_kes ?? booking.gross_total ?? 0);
                  const amountPaidKes = Number(booking.amount_paid_kes || 0);
                  const remainingKes = Math.max(totalKes - amountPaidKes, 0);
                  const items = Array.isArray(booking.items) ? booking.items : [];
                  const hasPhotoshoot = booking.add_photoshoot || booking.item_type === "photography" ||
                    items.some((item) => item.item_type === "photography");
                  const adminStatusLabel = booking.admin_status === "approved"
                    ? booking.funds_counted ? "Approved • Funds Counted" : "Approved — Funds Not Counted"
                    : booking.admin_status === "rejected" ? "Rejected" : "Pending Approval";
                  const bookedListings = items.length
                    ? items.map((item) => `${item.item_name || item.item_id}${item.item_location ? ` · ${item.item_location}` : ""} (${item.item_type === "property" ? "stay" : "activity"})`).join(", ")
                    : `${booking.property_name || "Booking request"}${booking.location ? ` · ${booking.location}` : ""}`;
                  const peopleSummary = items.length
                    ? items.map((item) => `${item.item_name || item.item_id}: ${Number(item.guests || 1)} ${item.item_type === "property" ? "guests" : "people"}`).join(" · ")
                    : `${Number(booking.guests || 1)} ${booking.property_name ? "guests" : "people"}`;
                  const paymentBusy = bookingActionPending === booking.id;
                  return <article className="booking-request-card" key={booking.id}>
                    <header className="booking-request-heading">
                      <div className="record-icon tone-violet">
                        {isExperienceBooking
                          ? <Compass size={18} aria-hidden="true" />
                          : isPhotographyBooking
                            ? <Camera size={18} aria-hidden="true" />
                          : <BedDouble size={18} aria-hidden="true" />}
                      </div>
                      <div className="record-main">
                        <strong>{booking.name}</strong>
                        <span>{booking.email || booking.phone || "No contact details"}</span>
                        {booking.message && <span>{booking.message}</span>}
                        {(booking.approved_at || booking.confirmed_at) && <span>
                          {booking.approved_at ? "Approved" : "Confirmed"} {new Date(booking.approved_at || booking.confirmed_at).toLocaleString()}
                          {booking.confirmation_admin_name ? ` by ${booking.confirmation_admin_name}` : ""}
                        </span>}
                      </div>
                      <div className="booking-status-badges">
                        <span className={`booking-status status-${booking.admin_status || booking.status}`}>
                          {adminStatusLabel}
                        </span>
                        {hasPhotoshoot && <span className="booking-camera-badge">
                          <Camera size={13} aria-hidden="true" />
                          {booking.photoshoot_slot || booking.time_slot ||
                            items.find((item) => item.item_type === "photography")?.time_slot || "Photoshoot"}
                        </span>}
                      </div>
                    </header>

                    <div className="booking-summary">
                      <div><span>{isExperienceBooking ? "Experience" : isPhotographyBooking ? "Photography package" : "Booked stay / activity"}</span>
                        <strong>{booking.experience_title || booking.photography_package_title || bookedListings}</strong></div>
                      <div><span>Total amount</span><strong>KES {totalKes.toLocaleString()}</strong></div>
                      <div><span>{isPhotographyBooking || isExperienceBooking ? "Date · time slot" : "Guests / people"}</span>
                        <strong>{isExperienceBooking
                          ? `${booking.scheduled_date ? new Date(`${booking.scheduled_date.slice(0, 10)}T00:00:00`).toLocaleDateString() : "Date not set"} · ${booking.time_slot || "Time not set"} · ${booking.guest_count || 1} guests`
                          : isPhotographyBooking
                            ? `${booking.scheduled_date ? new Date(`${booking.scheduled_date.slice(0, 10)}T00:00:00`).toLocaleDateString() : "Date not set"} · ${booking.time_slot || "Time not set"}`
                            : peopleSummary}</strong></div>
                      {isPhotographyBooking && <div>
                        <span>{booking.photography_audience === "host" ? "Property / unit" : "Shoot location"}</span>
                        <strong>{[booking.photography_location || booking.location, booking.photography_unit_size]
                          .filter(Boolean).join(" · ") || "To be confirmed"}</strong>
                      </div>}
                      {booking.add_photoshoot && <div>
                        <span>Stay photoshoot add-on</span>
                        <strong>{booking.photoshoot_slot || "Time not set"} · KES {Number(booking.photoshoot_fee_kes || 0).toLocaleString()}</strong>
                      </div>}
                      {booking.meeting_point_note && <div>
                        <span>Meeting point / check-in note</span>
                        <strong>{booking.meeting_point_note}</strong>
                      </div>}
                      {isExperienceBooking && <div>
                        <span>Payment prompt · pickup</span>
                        <strong>
                          {booking.payment_prompt_status || "not configured"} · {booking.pickup_requested
                            ? `Pickup requested${booking.latitude != null && booking.longitude != null
                              ? ` (${Number(booking.latitude).toFixed(4)}, ${Number(booking.longitude).toFixed(4)})`
                              : ""}`
                            : booking.guest_location_shared && booking.latitude != null && booking.longitude != null
                              ? `Location shared (${Number(booking.latitude).toFixed(4)}, ${Number(booking.longitude).toFixed(4)})`
                              : "No pickup / location"}
                        </strong>
                      </div>}
                    </div>

                    <form className="booking-workflow-form" onSubmit={(event) => updateBookingWorkflow(event, booking)}>
                      {booking.status === "pending_review" && <>
                        <div className="booking-meeting-point">
                          <label htmlFor={`approval-${booking.id}-meeting`}>Meeting Point / Check-in Note</label>
                          <input id={`approval-${booking.id}-meeting`} className="field" maxLength={500}
                            placeholder="Confirmed address, entrance or check-in instructions"
                            value={approvalForm.meetingPointNote || ""}
                            onChange={(event) => changeBookingApproval(booking.id, "meetingPointNote", event.target.value)} />
                        </div>
                        <div className="booking-approval-payment">
                          <label htmlFor={`approval-${booking.id}-amount`}>Funds received now (KES)</label>
                          <input id={`approval-${booking.id}-amount`} type="number" min="1" max={remainingKes} step="1" className="field"
                            value={approvalForm.amountKes}
                            onChange={(event) => changeBookingApproval(booking.id, "amountKes", event.target.value)} />
                          <span className="form-hint">
                            {booking.payment_option && booking.amount_due_kes != null
                              ? `Confirm the actual KES ${Number(booking.amount_due_kes || 0).toLocaleString()} received (${booking.payment_option || "selected"} payment). Approval counts funds and emails the guest.`
                              : "This amount is logged automatically when you approve."}
                          </span>
                        </div>
                        <div className="booking-decision-actions" aria-label="Booking decision">
                          <button type="button" className="booking-decision-button booking-approve"
                            disabled={bookingActionPending !== ""}
                            onClick={() => saveBookingWorkflow(booking, "approved")}>
                            <BadgeCheck size={17} aria-hidden="true" />
                            {paymentBusy ? "Saving…" : "Approve & Count Funds"}
                          </button>
                          <button type="button" className="booking-decision-button booking-reject"
                            disabled={bookingActionPending !== ""}
                            onClick={() => saveBookingWorkflow(booking, "unavailable")}>
                            <CalendarOff size={17} aria-hidden="true" />
                            {paymentBusy ? "Saving…" : isExperienceBooking || isPhotographyBooking ? "Mark unavailable" : "Reject booking"}
                          </button>
                        </div>
                      </>}
                      <div className="booking-schedule-list">
                        {isPhotographyBooking ? (
                          <fieldset className="booking-schedule">
                            <legend>Photography schedule</legend>
                            <p><strong>Date and time:</strong> {booking.scheduled_date ? new Date(`${booking.scheduled_date.slice(0, 10)}T00:00:00`).toLocaleDateString() : "Not set"} · {booking.time_slot || "Not set"}</p>
                            <p><strong>Meeting point / property:</strong> {booking.photography_location || booking.location || "To be confirmed"}</p>
                            {booking.photography_unit_size && <p><strong>Unit size:</strong> {booking.photography_unit_size}</p>}
                            {booking.latitude != null && booking.longitude != null && <p><strong>Shared location:</strong> {Number(booking.latitude).toFixed(5)}, {Number(booking.longitude).toFixed(5)}</p>}
                          </fieldset>
                        ) : schedule.items.length > 0 ? schedule.items.map((item) => (
                          <fieldset className="booking-schedule" key={item.id}>
                            <legend>{item.item_type === "property" ? "Stay" : "Activity"} · {item.item_name || item.item_id}</legend>
                            <div className="form-two">
                              <div><label htmlFor={`booking-${booking.id}-${item.id}-from`}>Start date</label>
                                <input id={`booking-${booking.id}-${item.id}-from`} type="date" className="field" required
                                  value={item.dateFrom} onChange={(event) => changeBookingSchedule(booking, "dateFrom", event.target.value, item.id)} /></div>
                              <div><label htmlFor={`booking-${booking.id}-${item.id}-to`}>End date</label>
                                <input id={`booking-${booking.id}-${item.id}-to`} type="date" className="field" required
                                  value={item.dateTo} onChange={(event) => changeBookingSchedule(booking, "dateTo", event.target.value, item.id)} /></div>
                              <div><label htmlFor={`booking-${booking.id}-${item.id}-time-from`}>Start time (optional)</label>
                                <input id={`booking-${booking.id}-${item.id}-time-from`} type="time" className="field"
                                  value={item.timeFrom} onChange={(event) => changeBookingSchedule(booking, "timeFrom", event.target.value, item.id)} /></div>
                              <div><label htmlFor={`booking-${booking.id}-${item.id}-time-to`}>End time (optional)</label>
                                <input id={`booking-${booking.id}-${item.id}-time-to`} type="time" className="field"
                                  value={item.timeTo} onChange={(event) => changeBookingSchedule(booking, "timeTo", event.target.value, item.id)} /></div>
                            </div>
                          </fieldset>
                        )) : (
                          <fieldset className="booking-schedule">
                            <legend>Stay dates</legend>
                            <div className="form-two">
                              <div><label htmlFor={`booking-${booking.id}-check-in`}>Check-in</label>
                                <input id={`booking-${booking.id}-check-in`} type="date" className="field" required
                                  value={schedule.checkIn} onChange={(event) => changeBookingSchedule(booking, "checkIn", event.target.value)} /></div>
                              <div><label htmlFor={`booking-${booking.id}-check-out`}>Check-out</label>
                                <input id={`booking-${booking.id}-check-out`} type="date" className="field" required
                                  value={schedule.checkOut} onChange={(event) => changeBookingSchedule(booking, "checkOut", event.target.value)} /></div>
                              <div><label htmlFor={`booking-${booking.id}-check-in-time`}>Check-in time (optional)</label>
                                <input id={`booking-${booking.id}-check-in-time`} type="time" className="field"
                                  value={schedule.checkInTime} onChange={(event) => changeBookingSchedule(booking, "checkInTime", event.target.value)} /></div>
                              <div><label htmlFor={`booking-${booking.id}-check-out-time`}>Check-out time (optional)</label>
                                <input id={`booking-${booking.id}-check-out-time`} type="time" className="field"
                                  value={schedule.checkOutTime} onChange={(event) => changeBookingSchedule(booking, "checkOutTime", event.target.value)} /></div>
                            </div>
                          </fieldset>
                        )}
                      </div>
                      {booking.status !== "pending_review" && <div className="form-two booking-status-controls">
                        <div><label htmlFor={`booking-${booking.id}-status`}>Request status</label>
                          <select id={`booking-${booking.id}-status`} className="field"
                            value={bookingStatuses[booking.id] || booking.status}
                            onChange={(event) => setBookingStatuses((current) => ({ ...current, [booking.id]: event.target.value }))}>
                            <option value="approved">Approved</option>
                            <option value="confirmed">Confirmed</option>
                            <option value="scheduled">Scheduled</option>
                            <option value="unavailable">Unavailable</option>
                            <option value="cancelled">Cancelled</option>
                          </select>
                        </div>
                        <button className="btn-ocean f-mono form-submit" disabled={bookingActionPending !== ""}>
                          <CalendarCheck size={17} aria-hidden="true" />
                          {paymentBusy ? "Saving…" : "Save status & schedule"}
                        </button>
                      </div>}
                    </form>

                    <section className="booking-funds" aria-label={`Funds for ${booking.name}`}>
                      <div className="booking-balance">
                        <span><CircleDollarSign size={17} aria-hidden="true" />Total</span><strong>KES {totalKes.toLocaleString()}</strong>
                        <span>Paid (net of refunds)</span><strong>KES {amountPaidKes.toLocaleString()}</strong>
                        <span>Remaining balance</span><strong>KES {remainingKes.toLocaleString()}</strong>
                      </div>
                    </section>

                    <section className="booking-payment-history">
                      <h3 className="f-display">Funds ledger</h3>
                      {(booking.payments || []).length === 0
                        ? <p className="form-hint">No funds recorded yet.</p>
                        : <div className="record-list">{booking.payments.map((payment) => (
                          <article className="record-card" key={payment.id}>
                            <div className={`record-icon ${payment.payment_kind === "refund" ? "tone-coral" : "tone-teal"}`}>
                              <CircleDollarSign size={18} aria-hidden="true" />
                            </div>
                            <div className="record-main">
                              <strong>{payment.payment_kind.replace(/_/g, " ")} · {payment.method} · KES {Number(payment.amount_kes).toLocaleString()}</strong>
                              <span>{payment.reference || "No reference"} · {new Date(payment.created_at).toLocaleString()}</span>
                              {payment.created_by_admin_name && <span>Recorded by {payment.created_by_admin_name}</span>}
                              {payment.notes && <span>{payment.notes}</span>}
                            </div>
                          </article>
                        ))}</div>}
                    </section>
                  </article>;
                })}
              </div>
            </section>
          </div>}

          {data && tab === "orders" && <section className="admin-panel">
            <SectionHeading Icon={ShoppingBag}>Marketplace orders</SectionHeading>
            {data.orders.length === 0 && <EmptyState>No marketplace orders yet.</EmptyState>}
            <div className="record-list">{data.orders.map((order) => <article className="record-card" key={order.id}>
              <div className="record-icon tone-amber"><ShoppingBag size={18} aria-hidden="true" /></div>
              <div className="record-main"><strong>{order.buyer_phone}</strong>
                <span>{order.items?.map((item) => `${item.quantity} × ${item.name}`).join(", ")}</span>
                <span>KES {Number(order.amount_due_kes).toLocaleString()} · {order.status} / {order.payment_status || "pending"}</span>
              </div>
              <span className="record-meta"><MapPin size={14} />{order.latitude}, {order.longitude}</span>
            </article>)}</div>
          </section>}

          {data && tab === "houses" && <div className="feature-grid">
            <section className="admin-panel">
              <SectionHeading Icon={houseForm.id ? Pencil : Plus}>{houseForm.id ? "Update house" : "Add a house"}</SectionHeading>
              <form className="admin-form" onSubmit={saveHouse}>
                <label htmlFor="house-name">House name</label>
                <input id="house-name" className="field" value={houseForm.name} required
                  onChange={(event) => updateHouseField("name", event.target.value)} />
                <div className="form-two">
                  <div><label htmlFor="house-location">Town / area</label><input id="house-location" className="field" value={houseForm.location} required
                    placeholder="e.g. Diani" onChange={(event) => updateHouseField("location", event.target.value)} /></div>
                  <div><label htmlFor="house-type">Type</label><input id="house-type" className="field" value={houseForm.type} required
                    onChange={(event) => updateHouseField("type", event.target.value)} /></div>
                </div>
                <div className="form-two">
                  <div><label htmlFor="house-price">Price per night (KES)</label><input id="house-price" type="number" min="1" className="field" value={houseForm.price} required
                    onChange={(event) => updateHouseField("price", event.target.value)} /></div>
                  <div><label htmlFor="house-capacity">Guest capacity</label><input id="house-capacity" type="number" min="1" className="field" value={houseForm.capacity}
                    onChange={(event) => updateHouseField("capacity", event.target.value)} /></div>
                </div>
                <label htmlFor="house-bedrooms">Bedrooms</label>
                <input id="house-bedrooms" type="number" min="0" className="field" value={houseForm.bedrooms}
                  onChange={(event) => updateHouseField("bedrooms", event.target.value)} />
                <label htmlFor="house-description">Description</label>
                <textarea id="house-description" className="field" rows="3" value={houseForm.blurb} required
                  onChange={(event) => updateHouseField("blurb", event.target.value)} />
                <h3 className="f-display">Guest arrival details</h3>
                <div className="form-two">
                  <div><label htmlFor="house-number">House number / unit</label><input id="house-number" className="field" value={houseForm.houseNumber}
                    onChange={(event) => updateHouseField("houseNumber", event.target.value)} /></div>
                  <div><label htmlFor="house-wifi-password">Wi-Fi password</label><input id="house-wifi-password" className="field" value={houseForm.wifiPassword}
                    onChange={(event) => updateHouseField("wifiPassword", event.target.value)} /></div>
                  <PhoneField id="house-cleaner-contact" label="Cleaner phone" value={houseForm.cleanerContact}
                    onChange={(value) => updateHouseField("cleanerContact", value)} />
                  <PhoneField id="house-chef-contact" label="Private chef phone" value={houseForm.chefContact}
                    onChange={(value) => updateHouseField("chefContact", value)} />
                </div>
                <label htmlFor="house-chef-cost-note">Private chef extra cost note</label>
                <textarea id="house-chef-cost-note" className="field" rows="2" value={houseForm.chefExtraCostNote}
                  onChange={(event) => updateHouseField("chefExtraCostNote", event.target.value)} />
                <div className="location-tools">
                  <SectionHeading Icon={MapPin}>Map location</SectionHeading>
                  <button type="button" className="secondary-action" onClick={useCurrentLocation} disabled={geoPending}>
                    <LocateFixed size={17} />{geoPending ? "Getting location…" : "Use current location"}
                  </button>
                </div>
                <p className="form-hint">Allow browser location to fill coordinates.</p>
                <div className="form-two">
                  <div><label htmlFor="house-latitude">Latitude</label><input id="house-latitude" type="number" step="any" min="-90" max="90" className="field" value={houseForm.latitude}
                    onChange={(event) => updateHouseField("latitude", event.target.value)} /></div>
                  <div><label htmlFor="house-longitude">Longitude</label><input id="house-longitude" type="number" step="any" min="-180" max="180" className="field" value={houseForm.longitude}
                    onChange={(event) => updateHouseField("longitude", event.target.value)} /></div>
                </div>
                <div className="form-actions">
                  <button className="btn-ocean f-mono form-submit"><Save size={17} />{houseForm.id ? "Save house" : "Add house"}</button>
                  {houseForm.id && <button type="button" className="secondary-action" onClick={() => setHouseForm(EMPTY_HOUSE)}>Cancel edit</button>}
                </div>
              </form>
              {houseForm.id && <ListingPhotoManager
                key={`property:${houseForm.id}`}
                itemType="property"
                itemId={houseForm.id}
                photos={(data.media || []).filter((photo) => photo.item_type === "property" && photo.item_id === houseForm.id)}
                photoForm={photoForm}
                setPhotoForm={setPhotoForm}
                onUpload={uploadPhoto}
                onDelete={deletePhoto}
                busy={photoBusy}
                deletingPhotoId={deletingPhotoId}
                onFilesChange={updatePhotoFiles}
              />}
            </section>
            <section className="admin-panel">
              <SectionHeading Icon={BedDouble}>Houses</SectionHeading>
              {data.properties.length === 0 && <EmptyState>No houses to show.</EmptyState>}
              <div className="record-list">{data.properties.map((house) => <article className="record-card" key={house.id}>
                <div className="record-icon tone-teal"><BedDouble size={18} aria-hidden="true" /></div>
                <div className="record-main"><strong>{house.name}</strong>
                  <span>{house.location} · {house.type}</span>
                  <span>KES {Number(house.price).toLocaleString()} / night · {house.bedrooms ?? "—"} bedrooms</span>
                  {house.latitude != null && house.longitude != null && <span>{Number(house.latitude).toFixed(5)}, {Number(house.longitude).toFixed(5)}</span>}
                </div>
                <button type="button" className="icon-action" aria-label={`Edit ${house.name}`} title={`Edit ${house.name}`}
                  onClick={() => {
                    setHouseForm({
                      id: house.id, name: house.name, location: house.location, type: house.type,
                      price: String(house.price), blurb: house.blurb || "", capacity: house.capacity == null ? "" : String(house.capacity),
                      bedrooms: house.bedrooms == null ? "" : String(house.bedrooms), latitude: house.latitude == null ? "" : String(house.latitude),
                      longitude: house.longitude == null ? "" : String(house.longitude),
                      houseNumber: house.house_number || "", wifiPassword: house.wifi_password || "",
                      cleanerContact: house.cleaner_contact || "", chefContact: house.chef_contact || "",
                      chefExtraCostNote: house.chef_extra_cost_note || "",
                    });
                    setPhotoForm({ itemType: "property", itemId: house.id, alt: "", files: [] });
                  }}><Pencil size={17} /></button>
              </article>)}</div>
            </section>
          </div>}

          {data && tab === "tours" && <div className="feature-grid">
            <section className="admin-panel">
              <SectionHeading Icon={tourForm.id ? Pencil : Plus}>{tourForm.id ? "Update tour" : "Add a tour"}</SectionHeading>
              <form className="admin-form" onSubmit={saveTour}>
                <label htmlFor="tour-name">Tour name</label>
                <input id="tour-name" className="field" value={tourForm.name} required
                  onChange={(event) => setTourForm({ ...tourForm, name: event.target.value })} />
                <div className="form-two">
                  <div><label htmlFor="tour-location">Town / area</label><input id="tour-location" className="field" value={tourForm.location} required
                    onChange={(event) => setTourForm({ ...tourForm, location: event.target.value })} /></div>
                  <div><label htmlFor="tour-price">Price (KES)</label><input id="tour-price" type="number" min="1" className="field" value={tourForm.price} required
                    onChange={(event) => setTourForm({ ...tourForm, price: event.target.value })} /></div>
                </div>
                <div className="form-two">
                  <div><label htmlFor="tour-category">Activity category</label>
                    <select id="tour-category" className="field" value={tourForm.activity} required
                      onChange={(event) => setTourForm({ ...tourForm, activity: event.target.value })}>
                      <option value="">Select a category</option>
                      {(data.activities || []).filter((activity) => activity.is_active).map((activity) =>
                        <option value={activity.name} key={activity.id}>{activity.name}</option>)}
                    </select>
                  </div>
                  <div><label htmlFor="tour-vendor">Vendor</label>
                    <select id="tour-vendor" className="field" value={tourForm.vendorId} required
                      onChange={(event) => setTourForm({ ...tourForm, vendorId: event.target.value })}>
                      <option value="">Select a vendor</option>
                      {(data.vendors || []).map((vendor) => <option value={vendor.id} key={vendor.id}>{vendor.name}</option>)}
                    </select>
                  </div>
                </div>
                <div className="form-two">
                  <div><label htmlFor="tour-duration">Duration</label><input id="tour-duration" className="field" value={tourForm.duration}
                    placeholder="e.g. Half day" onChange={(event) => setTourForm({ ...tourForm, duration: event.target.value })} /></div>
                  <div><label htmlFor="tour-capacity">Capacity</label><input id="tour-capacity" type="number" min="1" className="field" value={tourForm.capacity}
                    onChange={(event) => setTourForm({ ...tourForm, capacity: event.target.value })} /></div>
                </div>
                <label htmlFor="tour-description">Description</label>
                <textarea id="tour-description" className="field" rows="3" value={tourForm.blurb} required
                  onChange={(event) => setTourForm({ ...tourForm, blurb: event.target.value })} />
                <div className="form-two">
                  <div><label htmlFor="tour-latitude">Latitude (optional)</label><input id="tour-latitude" type="number" step="any" min="-90" max="90" className="field" value={tourForm.latitude}
                    onChange={(event) => setTourForm({ ...tourForm, latitude: event.target.value })} /></div>
                  <div><label htmlFor="tour-longitude">Longitude (optional)</label><input id="tour-longitude" type="number" step="any" min="-180" max="180" className="field" value={tourForm.longitude}
                    onChange={(event) => setTourForm({ ...tourForm, longitude: event.target.value })} /></div>
                </div>
                <p className="form-hint">Enter both coordinates, or leave both blank.</p>
                <div className="form-actions">
                  <button className="btn-ocean f-mono form-submit"><Save size={17} />{tourForm.id ? "Save tour" : "Add tour"}</button>
                  {tourForm.id && <button type="button" className="secondary-action" onClick={() => setTourForm(EMPTY_TOUR)}>Cancel edit</button>}
                </div>
              </form>
              {tourForm.id && <ListingPhotoManager
                key={`tour:${tourForm.id}`}
                itemType="tour"
                itemId={tourForm.id}
                photos={(data.media || []).filter((photo) => photo.item_type === "tour" && photo.item_id === tourForm.id)}
                photoForm={photoForm}
                setPhotoForm={setPhotoForm}
                onUpload={uploadPhoto}
                onDelete={deletePhoto}
                busy={photoBusy}
                deletingPhotoId={deletingPhotoId}
                onFilesChange={updatePhotoFiles}
              />}
            </section>
            <section className="admin-panel">
              <SectionHeading Icon={Compass}>Tours and experiences</SectionHeading>
              {data.tours.length === 0 && <EmptyState>No tours to show.</EmptyState>}
              <div className="record-list">{data.tours.map((tour) => <article className="record-card" key={tour.id}>
                <div className="record-icon tone-blue"><Compass size={18} aria-hidden="true" /></div>
                <div className="record-main"><strong>{tour.name}</strong>
                  <span>{tour.location} · {tour.activity || "No activity category"}</span>
                  <span>KES {Number(tour.price).toLocaleString()} · {tour.duration || "Duration not set"} · {tour.capacity ?? "—"} capacity</span>
                  {tour.latitude != null && tour.longitude != null && <span>{Number(tour.latitude).toFixed(5)}, {Number(tour.longitude).toFixed(5)}</span>}
                </div>
                <button type="button" className="icon-action" aria-label={`Edit ${tour.name}`} title={`Edit ${tour.name}`}
                  onClick={() => {
                    setTourForm({
                      id: tour.id, name: tour.name, location: tour.location, type: tour.type || "Tour Add-on",
                      price: String(tour.price), duration: tour.duration || "", activity: tour.activity || "",
                      capacity: tour.capacity == null ? "" : String(tour.capacity), vendorId: tour.vendor_id,
                      blurb: tour.blurb || "", latitude: tour.latitude == null ? "" : String(tour.latitude),
                      longitude: tour.longitude == null ? "" : String(tour.longitude),
                    });
                    setPhotoForm({ itemType: "tour", itemId: tour.id, alt: "", files: [] });
                  }}><Pencil size={17} /></button>
              </article>)}</div>
            </section>
          </div>}

          {Array.isArray(data) && tab === "activities" && <div className="feature-grid">
            <section className="admin-panel">
              <SectionHeading Icon={activityForm.id ? Pencil : Plus}>{activityForm.id ? "Update category" : "Add activity category"}</SectionHeading>
              <form className="admin-form" onSubmit={saveActivity}>
                <label htmlFor="activity-name">Category name</label>
                <input id="activity-name" className="field" value={activityForm.name} required
                  onChange={(event) => setActivityForm({ ...activityForm, name: event.target.value })} />
                <label htmlFor="activity-description">Description (optional)</label>
                <textarea id="activity-description" className="field" rows="3" value={activityForm.description}
                  onChange={(event) => setActivityForm({ ...activityForm, description: event.target.value })} />
                {activityForm.id && <label className="admin-checkbox">
                  <input type="checkbox" checked={activityForm.isActive}
                    onChange={(event) => setActivityForm({ ...activityForm, isActive: event.target.checked })} />
                  Available as a public tour filter
                </label>}
                <p className="form-hint">Renaming updates existing tours. Inactive categories are hidden from filters.</p>
                {activityForm.id && <p className="form-hint">Manage tour photos in Tours.</p>}
                <div className="form-actions">
                  <button className="btn-ocean f-mono form-submit"><Save size={17} />{activityForm.id ? "Save category" : "Add category"}</button>
                  {activityForm.id && <button type="button" className="secondary-action" onClick={() => setActivityForm(EMPTY_ACTIVITY)}>Cancel edit</button>}
                </div>
              </form>
            </section>
            <section className="admin-panel">
              <SectionHeading Icon={Activity}>Tour activity categories</SectionHeading>
              {data.length === 0 && <EmptyState>No activity categories. Add one before creating a tour.</EmptyState>}
              <div className="record-list">{data.map((activity) => <article className="record-card" key={activity.id}>
                <div className="record-icon tone-coral"><Activity size={18} aria-hidden="true" /></div>
                <div className="record-main"><strong>{activity.name}</strong>
                  <span>{activity.description || "No description"}</span>
                  <span>{activity.is_active ? "Shown in public filters" : "Hidden from public filters"}</span>
                </div>
                <button type="button" className="icon-action" aria-label={`Edit ${activity.name}`} title={`Edit ${activity.name}`}
                  onClick={() => setActivityForm({
                    id: activity.id, name: activity.name, description: activity.description || "", isActive: activity.is_active,
                  })}><Pencil size={17} /></button>
              </article>)}</div>
            </section>
          </div>}

          {data && tab === "items" && <div className="feature-grid">
            <section className="admin-panel">
              <SectionHeading Icon={itemForm.id ? Pencil : Plus}>{itemForm.id ? "Update marketplace item" : "Add marketplace item"}</SectionHeading>
              <form className="admin-form" onSubmit={saveItem}>
                <label htmlFor="item-name">Item name</label>
                <input id="item-name" className="field" value={itemForm.name} required
                  onChange={(event) => setItemForm({ ...itemForm, name: event.target.value })} />
                <div className="form-two">
                  <div><label htmlFor="item-category">Category</label><input id="item-category" className="field" value={itemForm.category} required
                    onChange={(event) => setItemForm({ ...itemForm, category: event.target.value })} /></div>
                  <div><label htmlFor="item-price">Price (KES)</label><input id="item-price" type="number" min="1" className="field" value={itemForm.priceKes} required
                    onChange={(event) => setItemForm({ ...itemForm, priceKes: event.target.value })} /></div>
                </div>
                <label htmlFor="item-description">Description</label>
                <textarea id="item-description" className="field" rows="3" value={itemForm.description} required
                  onChange={(event) => setItemForm({ ...itemForm, description: event.target.value })} />
                <label htmlFor="item-image">Image URL (optional)</label>
                <input id="item-image" type="url" className="field" value={itemForm.imageUrl}
                  onChange={(event) => setItemForm({ ...itemForm, imageUrl: event.target.value })} />
                {itemForm.imageUrl && <div className="item-image-preview">
                  <img src={mediaUrl(itemForm.imageUrl)} alt={`${itemForm.name || "Marketplace item"} preview`} />
                  <button type="button" className="secondary-action danger-action"
                    onClick={() => setItemForm((current) => ({ ...current, imageUrl: "" }))}>
                    <Trash2 size={16} aria-hidden="true" />Remove current image
                  </button>
                </div>}
                {itemForm.id && <label className="admin-checkbox">
                  <input type="checkbox" checked={itemForm.isActive}
                    onChange={(event) => setItemForm({ ...itemForm, isActive: event.target.checked })} />
                  Visible in the public marketplace
                </label>}
                <div className="form-actions">
                  <button className="btn-ocean f-mono form-submit"><Save size={17} />{itemForm.id ? "Save item" : "Add item"}</button>
                  {itemForm.id && <button type="button" className="secondary-action" onClick={() => setItemForm(EMPTY_ITEM)}>Cancel edit</button>}
                </div>
              </form>
            </section>
            <section className="admin-panel">
              <SectionHeading Icon={Tag}>Marketplace catalog</SectionHeading>
              {data.commodities.length === 0 && <EmptyState>No marketplace items to show.</EmptyState>}
              <div className="record-list">{data.commodities.map((item) => <article className="record-card" key={item.id}>
                <div className="record-icon tone-amber"><Package size={18} aria-hidden="true" /></div>
                <div className="record-main"><strong>{item.name}</strong>
                  <span>{item.category} · KES {Number(item.price_kes).toLocaleString()}</span>
                  <span>{item.is_active ? "Visible in marketplace" : "Hidden from marketplace"}</span>
                  {item.image_url && <a href={item.image_url} target="_blank" rel="noreferrer">View item image</a>}
                </div>
                <button type="button" className="icon-action" aria-label={`Edit ${item.name}`} title={`Edit ${item.name}`}
                  onClick={() => setItemForm({
                    id: item.id, name: item.name, category: item.category, description: item.description || "",
                    priceKes: String(item.price_kes), imageUrl: item.image_url || "", isActive: item.is_active,
                  })}><Pencil size={17} /></button>
                <button type="button" className="icon-action danger-action" aria-label={`Delete ${item.name}`}
                  title="Delete marketplace item" disabled={deletingItemId === item.id}
                  onClick={() => deleteMarketplaceItem(item)}><Trash2 size={17} /></button>
              </article>)}</div>
            </section>
          </div>}

          {data && tab === "photos" && <div className="feature-grid">
            <section className="admin-panel">
              <SectionHeading Icon={Upload}>Upload photos</SectionHeading>
              <form className="admin-form" onSubmit={uploadPhoto}>
                <label htmlFor="photo-listing">Where should these photos appear?</label>
                <select id="photo-listing" className="field" value={`${photoForm.itemType}:${photoForm.itemId}`}
                  onChange={(event) => {
                    const [itemType, itemId] = event.target.value.split(":");
                    setPhotoForm({ ...photoForm, itemType: itemType || "property", itemId: itemId || "", files: [] });
                  }} required>
                  <option value="property:">Select a destination</option>
                  {photoListings.map((item) => <option key={`${item.itemType}:${item.id}`} value={`${item.itemType}:${item.id}`}>
                    {item.itemType === "photography"
                      ? "Airbnb photography gallery"
                      : `${item.itemType === "property" ? "House" : "Tour"} · ${item.name}`}
                  </option>)}
                </select>
                <label htmlFor="photo-file">Image</label>
                <input id="photo-file" name="photo-file" type="file"
                  key={`${photoForm.itemType}:${photoForm.itemId}`}
                  accept="image/jpeg,image/png,image/webp,image/avif" multiple className="field"
                  onChange={updatePhotoFiles} required />
                <label htmlFor="photo-caption">Caption (optional)</label>
                <input id="photo-caption" className="field" value={photoForm.alt}
                  onChange={(event) => setPhotoForm((current) => ({ ...current, alt: event.target.value }))} />
                <p className="form-hint">Choose the public gallery or a house/tour listing. Up to 30 images per upload · JPEG, PNG, WebP or AVIF · 20 MB each.</p>
                {photoForm.files.length > 0 && <p className="form-hint" role="status">{photoForm.files.length} images selected.</p>}
                <button className="btn-ocean f-mono form-submit"><Upload size={17} />
                  {photoForm.files.length
                    ? `Upload ${photoForm.files.length} ${photoForm.files.length === 1 ? "photo" : "photos"}`
                    : "Upload photos"}
                </button>
              </form>
            </section>
            <section className="admin-panel">
              <SectionHeading Icon={ImageIcon}>Uploaded photos</SectionHeading>
              {data.media.length === 0 && <EmptyState>No photos uploaded yet.</EmptyState>}
              <div className="photo-grid">{data.media.map((photo) => <article className="photo-card" key={photo.id}>
                <img src={mediaUrl(photo.url)} alt={photo.alt || "Listing photo"} />
                <div className="photo-card-info"><strong>{photo.item_type === "photography" ? "Airbnb photography gallery" : `${photo.item_type} · ${photo.item_id}`}</strong><span>{photo.alt || "No caption"}</span></div>
                <button type="button" className="icon-action danger-action" aria-label="Delete photo" title="Delete photo"
                  disabled={deletingPhotoId === photo.id}
                  onClick={() => deletePhoto(photo.id)}><Trash2 size={17} /></button>
              </article>)}</div>
            </section>
          </div>}

          {data && tab === "availability" && <div className="feature-grid">
            <section className="admin-panel"><SectionHeading Icon={CalendarOff}>Availability blocks</SectionHeading>
              {data.availability.length === 0 && <EmptyState>No availability blocks.</EmptyState>}
              <div className="record-list">{data.availability.map((block) => <article className="record-card" key={block.id}>
                <div className="record-icon tone-rose"><CalendarOff size={18} /></div>
                <div className="record-main"><strong>{block.item_type} · {block.item_id}</strong>
                  <span>{String(block.start_date).slice(0, 10)} — {String(block.end_date).slice(0, 10)}</span><span>{block.reason || "Blocked"}</span></div>
              </article>)}</div>
            </section>
            <section className="admin-panel"><SectionHeading Icon={LockKeyhole}>Active inventory locks</SectionHeading>
              {data.locks.length === 0 && <EmptyState>No active inventory locks.</EmptyState>}
              <div className="record-list">{data.locks.map((lock) => <article className="record-card" key={lock.id}>
                <div className="record-icon tone-blue"><LockKeyhole size={18} /></div>
                <div className="record-main"><strong>{lock.item_type} · {lock.item_id}</strong>
                  <span>{String(lock.date_from).slice(0, 10)} — {String(lock.date_to).slice(0, 10)}</span><span>Expires {new Date(lock.expires_at).toLocaleString()}</span></div>
              </article>)}</div>
            </section>
          </div>}

          {data && tab === "payouts" && <div className="feature-grid">
            <section className="admin-panel"><SectionHeading Icon={CircleDollarSign}>Vendor payouts</SectionHeading>
              <article className="card metric booking-counted-funds">
                <span className="metric-label">Counted booking funds</span>
                <strong>KES {Number(data.countedBookingFundsKes || 0).toLocaleString()}</strong>
              </article>
              {data.payouts.length === 0 && <EmptyState>No vendor payouts yet.</EmptyState>}
              <div className="record-list">{data.payouts.map((row) => <article className="record-card" key={row.name}>
                <div className="record-icon tone-violet"><Wallet size={18} /></div>
                <div className="record-main"><strong>{row.name}</strong><span>Gross KES {Number(row.gross).toLocaleString()}</span>
                  <span>Net KES {Number(row.net).toLocaleString()}</span></div>
              </article>)}</div>
            </section>
            <section className="admin-panel"><SectionHeading Icon={ImageIcon}>Listing media</SectionHeading>
              {data.media.length === 0 && <EmptyState>No listing media yet.</EmptyState>}
              <div className="record-list">{data.media.map((item) => <article className="record-card" key={item.id}>
                <div className="record-icon tone-rose"><ImageIcon size={18} /></div>
                <div className="record-main"><strong>{item.item_type} · {item.item_id}</strong>
                  <a href={item.url} target="_blank" rel="noreferrer">{item.alt || "View media"}</a></div>
              </article>)}</div>
            </section>
          </div>}
        </section>}
      </section>
    </main>
  );
}
