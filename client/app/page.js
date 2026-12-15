import HomeExperienceGallery from "../components/HomeExperienceGallery.jsx";
import HomePhotographyShortcut from "../components/HomePhotographyShortcut.jsx";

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

      <HomePhotographyShortcut />

      <HomeExperienceGallery />
    </div>
  );
}
