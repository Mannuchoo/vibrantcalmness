import {
  ArrowRight,
  BadgeCheck,
  Camera,
  Headset,
  Route,
  Tag,
} from "lucide-react";
import Link from "next/link";
import HomeExperienceGallery from "../components/HomeExperienceGallery.jsx";

export default function Home() {
  return (
    <div>
      <section className="bg-ocean text-white home-hero">
        <div className="home-hero-inner">
          <div>
            <h1 className="f-display" style={{ fontSize: 42, lineHeight: 1.1, maxWidth: 620 }}>
              Your coastal Kenya address, sorted.
            </h1>
            <p className="text-cream-90" style={{ marginTop: 20, maxWidth: 560 }}>
              Find a place to stay, local tours and the things you need for a memorable trip — all supported by a team that knows the coast.
            </p>
          </div>
        </div>
      </section>

      <section className="photography-spotlight-wrap" aria-label="Photography">
        <div className="photography-spotlight">
          <div className="photography-spotlight-copy">
            <span className="photography-spotlight-icon"><Camera aria-hidden="true" /></span>
            <div>
              <h2>Coastal &amp; Villa Photography</h2>
              <p>Personal &amp; golden-hour shoots for travellers, plus crisp listing &amp; interior photography for hosts.</p>
            </div>
          </div>
          <Link className="photography-spotlight-cta" href="/photography">
            Explore Photography <ArrowRight aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section className="max-w-5" style={{ paddingTop: 56, paddingBottom: 56 }}>
        <div className="home-benefits grid grid-4">
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}><span className="icon-tile tone-coral"><Tag aria-hidden="true" /></span><p style={{ fontSize: 14 }}>Best price, booked direct</p></div>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}><span className="icon-tile tone-violet"><BadgeCheck aria-hidden="true" /></span><p style={{ fontSize: 14 }}>Every listing verified in person</p></div>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}><span className="icon-tile tone-teal"><Headset aria-hidden="true" /></span><p style={{ fontSize: 14 }}>24/7 support during your stay</p></div>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}><span className="icon-tile tone-rose"><Route aria-hidden="true" /></span><p style={{ fontSize: 14 }}>Local routes, tailored to you</p></div>
        </div>
      </section>

      <HomeExperienceGallery />
    </div>
  );
}
