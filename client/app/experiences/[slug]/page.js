import ExperienceDetails from "../../../components/ExperienceDetails.jsx";

export default function ExperiencePage({ params }) {
  return <ExperienceDetails slug={params.slug} />;
}
