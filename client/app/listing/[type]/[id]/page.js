import ListingDetails from "../../../../components/ListingDetails.jsx";

export default function ListingPage({ params }) {
  return <ListingDetails itemType={params.type} itemId={params.id} />;
}
