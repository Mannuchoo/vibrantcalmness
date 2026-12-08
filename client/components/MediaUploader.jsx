"use client";

import { useState } from "react";
import { ImagePlus, Trash2, Loader2 } from "lucide-react";
import { api } from "../lib/api.js";

/**
 * MediaUploader — vendor-owned photo management.
 *
 * Emulation of upload: hosts/guides paste a public image URL (or drop in a
 * data-URL / local path) which is stored against their listing. Real object
 * storage (S3 etc.) can later replace the url value without changing the
 * contract.
 */
export default function MediaUploader({ token, itemType, itemId, title }) {
  const [media, setMedia] = useState([]);
  const [url, setUrl] = useState("");
  const [alt, setAlt] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const refresh = () => {
    if (!itemId) return;
    setLoading(true);
    api.getVendorMedia(token, itemType, itemId)
      .then(setMedia)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  const add = async () => {
    if (!url.trim() || !itemId) return;
    setBusy(true);
    setError(null);
    try {
      await api.addVendorMedia(token, { itemType, itemId, url: url.trim(), alt: alt.trim() || null });
      setUrl("");
      setAlt("");
      refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id) => {
    await api.deleteVendorMedia(token, id);
    refresh();
  };

  return (
    <div className="card" style={{ padding: 16 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <p className="f-mono text-ocean" style={{ fontSize: 11, textTransform: "uppercase" }}>
          <ImagePlus size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />
          {title || "Media"}
        </p>
        <button onClick={refresh} className="f-mono text-ocean" style={{ fontSize: 10, textTransform: "uppercase", background: "none", border: "none", cursor: "pointer" }}>
          refresh
        </button>
      </div>

      {media.length === 0 && !loading && (
        <p className="text-ink-60" style={{ fontSize: 13, margin: "8px 0" }}>No photos yet.</p>
      )}
      {loading && <Loader2 className="spin text-ocean" size={16} style={{ margin: "8px 0" }} />}

      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(96px, 1fr))", gap: 8, margin: "10px 0" }}>
        {media.map((m) => (
          <div key={m.id} style={{ position: "relative", border: "1px solid var(--sand-2)", borderRadius: 6, overflow: "hidden" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={m.url} alt={m.alt || ""} style={{ width: "100%", height: 72, objectFit: "cover", display: "block" }} />
            <button
              onClick={() => remove(m.id)}
              title="Remove photo"
              className="pill-coral"
              style={{ position: "absolute", right: 4, top: 4, border: "none", background: "var(--coral)", color: "white", borderRadius: 999, width: 22, height: 22, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
            >
              <Trash2 size={12} />
            </button>
          </div>
        ))}
      </div>

      <div className="grid" style={{ gridTemplateColumns: "2fr 1fr auto", gap: 8, alignItems: "end" }}>
        <div>
          <label className="f-mono text-ink-60" style={{ fontSize: 10, textTransform: "uppercase" }}>Image URL</label>
          <input className="field" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" style={{ fontSize: 12 }} />
        </div>
        <div>
          <label className="f-mono text-ink-60" style={{ fontSize: 10, textTransform: "uppercase" }}>Caption</label>
          <input className="field" value={alt} onChange={(e) => setAlt(e.target.value)} placeholder="optional" style={{ fontSize: 12 }} />
        </div>
        <button onClick={add} disabled={busy || !url.trim()} className="btn-ocean f-mono" style={{ fontSize: 11, padding: "10px 14px", borderRadius: 6 }}>
          {busy ? "Saving…" : "Add photo"}
        </button>
      </div>
      {error && <p className="text-coral" style={{ fontSize: 12, marginTop: 8 }}>{error}</p>}
    </div>
  );
}