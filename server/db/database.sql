-- ============================================================================
-- Vibrantcalmness — Unified PostgreSQL schema + seed data
-- Single canonical database file (replaces the split 001/002/003 migrations).
-- Idempotent: safe to re-run against an existing database.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

---------------------------------------------------------------------------
-- VENDORS — hosts & guides (multi-tenant)
---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS vendors (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name            TEXT NOT NULL,
  email           TEXT NOT NULL UNIQUE,
  phone           TEXT,
  role            TEXT NOT NULL CHECK (role IN ('host', 'guide')),
  commission_rate NUMERIC(5,4) NOT NULL DEFAULT 0.15,
  api_token       TEXT NOT NULL UNIQUE,
  is_email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  is_phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS is_email_verified BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS is_phone_verified BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS admins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL,
  password_hash TEXT,
  api_token TEXT NOT NULL UNIQUE,
  is_email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  is_phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE admins ADD COLUMN IF NOT EXISTS password_hash TEXT;

CREATE TABLE IF NOT EXISTS commodities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id UUID REFERENCES vendors(id),
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  price_kes INTEGER NOT NULL CHECK (price_kes > 0),
  image_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_commodities_active ON commodities(is_active, category);

CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_token TEXT NOT NULL UNIQUE,
  buyer_phone TEXT NOT NULL,
  latitude NUMERIC(9,6) NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude NUMERIC(9,6) NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  total_kes INTEGER NOT NULL CHECK (total_kes > 0),
  payment_option TEXT NOT NULL CHECK (payment_option IN ('full', 'deposit')),
  amount_due_kes INTEGER NOT NULL CHECK (amount_due_kes > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'cancelled')),
  payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'failed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at DESC);

CREATE TABLE IF NOT EXISTS order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  commodity_id UUID NOT NULL REFERENCES commodities(id),
  commodity_name TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_kes INTEGER NOT NULL CHECK (unit_price_kes > 0),
  line_total_kes INTEGER NOT NULL CHECK (line_total_kes > 0)
);

CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  provider_reference TEXT UNIQUE,
  amount_kes INTEGER NOT NULL CHECK (amount_kes > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'cancelled')),
  prompt_status TEXT NOT NULL DEFAULT 'not_configured' CHECK (prompt_status IN ('not_configured', 'sent', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS payment_webhook_events (
  event_id TEXT PRIMARY KEY,
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

---------------------------------------------------------------------------
-- DESTINATIONS — place-based discovery hubs
---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS destinations (
  id              SERIAL PRIMARY KEY,
  slug            VARCHAR(120) UNIQUE NOT NULL,
  name            VARCHAR(140) NOT NULL,
  region_tag      VARCHAR(80) NOT NULL,
  headline        VARCHAR(220) NOT NULL,
  summary         TEXT NOT NULL,
  best_for        TEXT[] DEFAULT '{}',
  getting_there   TEXT,
  local_movement  TEXT,
  local_highlights JSONB DEFAULT '[]'::jsonb,
  hero_image_url  TEXT,
  is_active       BOOLEAN DEFAULT TRUE,
  sort_order      INTEGER DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO destinations
  (slug, name, region_tag, headline, summary, best_for, getting_there, local_movement, local_highlights, sort_order)
VALUES
  (
    'shanzu', 'Shanzu', 'North Coast',
    'A relaxed North Coast base close to Mombasa',
    'Shanzu pairs wide beaches and resort-side calm with convenient access to Mombasa, making it an easy base for both slow beach days and city exploring.',
    ARRAY['Beach breaks', 'Families', 'Easy city access'],
    'Fly into Moi International Airport and continue by road via the Mombasa–Malindi Highway. Allow extra time for traffic around the island and Nyali Bridge.',
    'Tuk-tuks and ride-hailing work well for short trips; agree a fare before setting off in a tuk-tuk. Use a pre-arranged taxi for airport transfers or late-night journeys.',
    '[{"name":"Shanzu Beach","description":"A broad, relaxed stretch of the North Coast shoreline."},{"name":"Mombasa Marine National Park","description":"Reef and marine life excursions are available from the coast."},{"name":"Bamburi waterfront","description":"Nearby dining and beach spots for an easy evening out."}]'::jsonb,
    1
  ),
  (
    'watamu', 'Watamu', 'Kilifi Coast',
    'Reef, creek and coastal forest in one slow-paced escape',
    'Watamu is known for clear-water reef trips, turtle conservation and the mangrove channels of Mida Creek, with a small-town feel that rewards unhurried days.',
    ARRAY['Snorkelling', 'Nature lovers', 'Slow travel'],
    'The nearest commercial airport is Malindi, around a short road transfer away; road travellers can reach Watamu from Mombasa via the Mombasa–Malindi Highway.',
    'Use tuk-tuks for town and beach transfers, and arrange a trusted driver for longer trips. Confirm boat departure points and return times with your activity guide.',
    '[{"name":"Watamu Marine National Park","description":"Protected coral gardens and clear-water snorkelling."},{"name":"Mida Creek","description":"Mangrove channels, birdlife and calm-water paddling."},{"name":"Local turtle conservation","description":"Community-led conservation visits introduce the area''s nesting turtles."}]'::jsonb,
    2
  ),
  (
    'diani', 'Diani', 'South Coast',
    'Long white-sand beaches and warm-water adventures',
    'Diani stretches along the South Coast with soft white sand, reef-fringed water, watersports and a lively collection of cafes and small local businesses.',
    ARRAY['Beach holidays', 'Watersports', 'Couples and groups'],
    'Fly directly to Ukunda Airstrip or travel from Mombasa by road and ferry across the Likoni Channel. Build ferry queues into road-transfer plans.',
    'Tuk-tuks and ride-hailing are convenient along the beach road. For the Likoni crossing or trips beyond Diani, agree a pickup and return plan with your driver.',
    '[{"name":"Diani Beach","description":"A long shoreline for swimming, beach walks and sunset views."},{"name":"Kisite-Mpunguti Marine Park","description":"Boat excursions offer reef, island and dolphin-watching opportunities."},{"name":"Colobus Conservation","description":"A local conservation centre focused on protecting primates and coastal forest."}]'::jsonb,
    3
  ),
  (
    'mombasa-malindi-highway', 'Mombasa–Malindi Highway', 'Coastal Corridor',
    'A road-trip corridor linking the North Coast',
    'This busy coastal route connects Mombasa with beach towns and nature stops farther north. Treat it as a flexible travel corridor rather than a single town, and plan transfers around traffic.',
    ARRAY['Road trips', 'Multi-stop stays', 'Coastal exploration'],
    'The route begins in Mombasa and continues north through the North Coast toward Kilifi, Watamu and Malindi. Moi International Airport is the main air gateway for the southern end.',
    'Use pre-booked taxis or reputable ride-hailing for inter-town transfers. Local tuk-tuks suit short hops only; confirm the destination and fare before boarding.',
    '[{"name":"Mombasa Old Town","description":"Swahili architecture, historic lanes and local food near the route''s southern end."},{"name":"Kilifi Creek","description":"A scenic stop with creek views and a relaxed waterfront."},{"name":"Malindi","description":"A historic coastal town and gateway to nearby marine and nature experiences."}]'::jsonb,
    4
  ),
  (
    'naivasha', 'Naivasha', 'Great Rift Valley',
    'Lakeside wildlife and open Rift Valley scenery',
    'Naivasha offers a fresh-water contrast to the coast, with boat trips, birdlife, open landscapes and easy access to walking and cycling experiences around the lake.',
    ARRAY['Wildlife', 'Birdwatching', 'Outdoor weekends'],
    'Naivasha is about a two-hour drive northwest of Nairobi in typical conditions. Private transfers and intercity buses use the Nairobi–Nakuru highway; check current road conditions before departure.',
    'The lakeside area is spread out, so arrange a driver for lodge, park and activity transfers. Confirm boat operators and wildlife-viewing arrangements through established local providers.',
    '[{"name":"Lake Naivasha","description":"Fresh-water boat trips and birdwatching among the lakeside habitats."},{"name":"Crescent Island","description":"Guided walking safaris among plains wildlife on a lake peninsula."},{"name":"Hell''s Gate National Park","description":"A dramatic landscape for guided cycling, walking and geothermal scenery."}]'::jsonb,
    5
  )
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  region_tag = EXCLUDED.region_tag,
  headline = EXCLUDED.headline,
  summary = EXCLUDED.summary,
  best_for = EXCLUDED.best_for,
  getting_there = EXCLUDED.getting_there,
  local_movement = EXCLUDED.local_movement,
  local_highlights = EXCLUDED.local_highlights,
  sort_order = EXCLUDED.sort_order,
  updated_at = now();

---------------------------------------------------------------------------
-- EXPERIENCES — curated, bookable local activities
---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS experiences (
  id                  SERIAL PRIMARY KEY,
  slug                VARCHAR(120) UNIQUE NOT NULL,
  destination_slug    VARCHAR(120) REFERENCES destinations(slug) ON DELETE SET NULL,
  title               VARCHAR(180) NOT NULL,
  category            VARCHAR(80) NOT NULL,
  summary             TEXT NOT NULL,
  duration_hours      NUMERIC(4,1) NOT NULL CHECK (duration_hours > 0),
  price_per_person_kes NUMERIC(10,2) NOT NULL CHECK (price_per_person_kes > 0),
  time_slots          TEXT[] NOT NULL DEFAULT ARRAY['08:00 AM', '04:30 PM']::text[],
  max_guests          INTEGER NOT NULL DEFAULT 10 CHECK (max_guests > 0),
  meeting_point       TEXT NOT NULL,
  pickup_available   BOOLEAN NOT NULL DEFAULT TRUE,
  included_items      TEXT[] NOT NULL DEFAULT '{}',
  vibe_tags           TEXT[] NOT NULL DEFAULT '{}',
  guide_contact       VARCHAR(80) NOT NULL,
  what_to_bring       TEXT,
  hero_image_url      TEXT,
  is_active           BOOLEAN NOT NULL DEFAULT TRUE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE experiences ADD COLUMN IF NOT EXISTS vibe_tags TEXT[] NOT NULL DEFAULT '{}';

INSERT INTO experiences
  (slug, destination_slug, title, category, summary, duration_hours, price_per_person_kes,
   time_slots, max_guests, meeting_point, pickup_available, included_items, guide_contact, what_to_bring)
VALUES
  (
    'mida-creek-sunset-boat-boardwalk', 'watamu',
    'Mida Creek Sunset Boat & Boardwalk', 'Creek & Sunset',
    'Glide through the mangrove channels as the light softens, then walk the community boardwalk for wide creek views and coastal birdlife.',
    2.5, 4200.00, ARRAY['08:00 AM', '04:30 PM'], 10,
    'Mida Creek Community Boardwalk entrance, Watamu',
    TRUE, ARRAY['Local boat guide', 'Community boardwalk entry', 'Bottled drinking water'],
    '+254 700 100 101', 'Bring a sun hat, light layers for the return boat ride and a camera.'
  ),
  (
    'diani-coral-reef-snorkeling-dolphin-trip', 'diani',
    'Coral Reef Snorkeling & Dolphin Trip', 'Marine & Reef',
    'Join a small-group boat trip to the reef for guided snorkeling, with time to look for dolphins while respecting wildlife and marine-park guidance.',
    4.0, 7800.00, ARRAY['08:00 AM', '01:30 PM'], 10,
    'Diani Beach, agreed beach access point confirmed after booking',
    TRUE, ARRAY['Licensed boat crew', 'Snorkel mask and fins', 'Marine-park entry', 'Drinking water'],
    '+254 700 100 102', 'Bring swimwear, reef-safe sun protection, a towel and any personal medication.'
  ),
  (
    'shanzu-old-town-fort-jesus-heritage-walk', 'shanzu',
    'Old Town & Fort Jesus Heritage Walk', 'Culture & Food',
    'Travel from the North Coast into Mombasa for a guided walk through Old Town lanes and the Fort Jesus museum, with stories of the port and Swahili heritage.',
    4.5, 5600.00, ARRAY['08:00 AM', '09:30 AM'], 10,
    'Fort Jesus main entrance, Mombasa Old Town',
    TRUE, ARRAY['Local heritage guide', 'Fort Jesus entry', 'Bottled drinking water'],
    '+254 700 100 103', 'Wear comfortable walking shoes and bring sun protection; modest clothing is recommended.'
  ),
  (
    'highway-coastal-spice-tamarind-tasting', 'mombasa-malindi-highway',
    'Highway Coastal Spice & Tamarind Tasting', 'Culture & Food',
    'Meet local makers along the coastal corridor to explore aromatic spice blends and taste tamarind favourites, with an introduction to everyday Swahili food traditions.',
    3.0, 3500.00, ARRAY['10:00 AM', '03:00 PM'], 8,
    'Bamburi public meeting point on the Mombasa–Malindi Highway; exact pin shared after confirmation',
    TRUE, ARRAY['Local food host', 'Guided tasting portions', 'Bottled drinking water'],
    '+254 700 100 104', 'Bring comfortable shoes and let the host know about allergies before the tasting.'
  ),
  (
    'watamu-reef-and-turtle-conservation', 'watamu',
    'Watamu Reef & Turtle Conservation Visit', 'Marine & Reef',
    'Explore a protected reef with a local marine guide, then learn how community conservation supports nesting turtles and healthy shorelines.',
    3.5, 6500.00, ARRAY['08:00 AM', '01:30 PM'], 8,
    'Watamu Marine National Park visitor meeting point',
    TRUE, ARRAY['Marine guide', 'Snorkel equipment', 'Conservation centre visit', 'Drinking water'],
    '+254 700 100 105', 'Bring swimwear, reef-safe sun protection and a towel; wildlife sightings are not guaranteed.'
  ),
  (
    'diani-swahili-breakfast-and-beach-wellness', 'diani',
    'Diani Swahili Breakfast & Beach Wellness', 'Wellness',
    'Start with a locally prepared Swahili breakfast before a gentle guided beach stretch and a quiet shoreline walk.',
    2.0, 3200.00, ARRAY['08:00 AM', '04:30 PM'], 8,
    'Diani Beach public access beside the main beach road',
    TRUE, ARRAY['Swahili breakfast tasting', 'Local wellness host', 'Herbal tea'],
    '+254 700 100 106', 'Bring comfortable clothing, a refillable water bottle and notify the host of dietary needs.'
  ),
  (
    'shanzu-bamburi-coast-and-market-walk', 'shanzu',
    'Bamburi Coast & Local Market Walk', 'Culture & Food',
    'Walk a relaxed stretch of the North Coast with a local host, stopping at a neighbourhood market to learn about seasonal produce and coastal flavours.',
    2.5, 2800.00, ARRAY['08:00 AM', '04:30 PM'], 10,
    'Bamburi public beach access near the main coastal road',
    TRUE, ARRAY['Local host', 'Market tasting portions', 'Drinking water'],
    '+254 700 100 107', 'Wear comfortable walking shoes and bring sun protection and small cash for optional purchases.'
  ),
  (
    'highway-kilifi-creek-mangrove-paddle', 'mombasa-malindi-highway',
    'Kilifi Creek Mangrove Paddle', 'Creek & Sunset',
    'Paddle a sheltered section of Kilifi Creek with a local guide and learn how mangroves support coastal wildlife and livelihoods.',
    2.5, 4800.00, ARRAY['08:00 AM', '04:30 PM'], 8,
    'Kilifi Creek public waterfront launch point',
    TRUE, ARRAY['Kayak and paddle', 'Safety briefing', 'Local guide', 'Drinking water'],
    '+254 700 100 108', 'Bring quick-dry clothing, sun protection and a spare shirt.'
  ),
  (
    'naivasha-lake-birdlife-boat-safari', 'naivasha',
    'Lake Naivasha Birdlife Boat Safari', 'Wildlife & Nature',
    'Take a guided boat outing on Lake Naivasha to look for resident waterbirds and learn about the lake edge habitats.',
    2.0, 5200.00, ARRAY['08:00 AM', '04:30 PM'], 8,
    'Public boat landing near the Naivasha lakeshore; operator confirms the exact pier',
    TRUE, ARRAY['Licensed boat guide', 'Life jackets', 'Birdlife introduction'],
    '+254 700 100 109', 'Bring a hat, binoculars if available and a light layer for the water.'
  ),
  (
    'naivasha-crescent-island-guided-walk', 'naivasha',
    'Crescent Island Guided Wildlife Walk', 'Wildlife & Nature',
    'Explore Crescent Island on foot with an experienced guide, learning about the peninsula landscape and its plains wildlife.',
    3.0, 6800.00, ARRAY['08:00 AM', '01:30 PM'], 8,
    'Crescent Island boat landing, Lake Naivasha',
    TRUE, ARRAY['Local walking guide', 'Island entry', 'Boat transfer'],
    '+254 700 100 110', 'Wear closed walking shoes, bring sun protection and follow the guide’s wildlife-safety instructions.'
  )
ON CONFLICT (slug) DO UPDATE SET
  destination_slug = EXCLUDED.destination_slug,
  title = EXCLUDED.title,
  category = EXCLUDED.category,
  summary = EXCLUDED.summary,
  duration_hours = EXCLUDED.duration_hours,
  price_per_person_kes = EXCLUDED.price_per_person_kes,
  time_slots = EXCLUDED.time_slots,
  max_guests = EXCLUDED.max_guests,
  meeting_point = EXCLUDED.meeting_point,
  pickup_available = EXCLUDED.pickup_available,
  included_items = EXCLUDED.included_items,
  guide_contact = EXCLUDED.guide_contact,
  what_to_bring = EXCLUDED.what_to_bring,
  updated_at = now();
CREATE INDEX IF NOT EXISTS idx_experiences_destination_active
  ON experiences(destination_slug, is_active, category);
CREATE INDEX IF NOT EXISTS idx_experiences_vibe_tags ON experiences USING GIN (vibe_tags);

---------------------------------------------------------------------------
-- PHOTOGRAPHY — coastal sessions for guests and property shoots for hosts
---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS photography_packages (
  id              SERIAL PRIMARY KEY,
  slug            VARCHAR(120) UNIQUE NOT NULL,
  audience        VARCHAR(20) NOT NULL CHECK (audience IN ('tourist', 'host')),
  destination_slug VARCHAR(120) REFERENCES destinations(slug) ON DELETE SET NULL,
  title           VARCHAR(180) NOT NULL,
  summary         TEXT NOT NULL,
  duration_hours  NUMERIC(4,1) NOT NULL CHECK (duration_hours > 0),
  price_kes       NUMERIC(10,2) NOT NULL CHECK (price_kes > 0),
  deliverables    TEXT[] NOT NULL DEFAULT '{}',
  time_slots      TEXT[] NOT NULL DEFAULT '{"07:30 AM (Morning Light)", "04:30 PM (Golden Hour)"}',
  sample_images   TEXT[] NOT NULL DEFAULT '{}',
  vibe_tags       TEXT[] NOT NULL DEFAULT '{}',
  is_active       BOOLEAN NOT NULL DEFAULT TRUE
);
ALTER TABLE photography_packages ADD COLUMN IF NOT EXISTS vibe_tags TEXT[] NOT NULL DEFAULT '{}';
CREATE INDEX IF NOT EXISTS idx_photography_packages_audience_active
  ON photography_packages(audience, is_active, destination_slug);
CREATE INDEX IF NOT EXISTS idx_photography_packages_vibe_tags
  ON photography_packages USING GIN (vibe_tags);

INSERT INTO photography_packages
  (slug, audience, destination_slug, title, summary, duration_hours, price_kes,
   deliverables, time_slots, sample_images, is_active)
VALUES
  (
    'golden-hour-beach-reef-portrait-session', 'tourist', NULL,
    'Golden Hour Beach & Reef Portrait Session',
    'A relaxed coastal portrait session along Diani or Shanzu, planned around soft light and your preferred beach access.',
    1.5, 12500.00,
    ARRAY['12 edited high-resolution images', 'Private 90-minute session', 'Online gallery delivered within 5 days'],
    ARRAY['07:30 AM (Morning Light)', '04:30 PM (Golden Hour)'],
    ARRAY[
      'https://images.unsplash.com/photo-1518837695005-2083093ee35b?auto=format&fit=crop&w=700&q=80',
      'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=700&q=80',
      'https://images.unsplash.com/photo-1473116763249-2faaef81ccda?auto=format&fit=crop&w=700&q=80'
    ], TRUE
  ),
  (
    'mida-creek-sunset-boardwalk-editorial-shoot', 'tourist', 'watamu',
    'Mida Creek Sunset & Boardwalk Editorial Shoot',
    'A warm, editorial-style portrait walk through the Mida Creek boardwalk and its mangrove sunset viewpoints.',
    2.0, 16500.00,
    ARRAY['18 edited high-resolution images', 'Private two-hour session', 'Boardwalk meeting-point coordination'],
    ARRAY['04:30 PM (Golden Hour)'],
    ARRAY[
      'https://images.unsplash.com/photo-1473116763249-2faaef81ccda?auto=format&fit=crop&w=700&q=80',
      'https://images.unsplash.com/photo-1500375592092-40eb2168fd21?auto=format&fit=crop&w=700&q=80',
      'https://images.unsplash.com/photo-1518837695005-2083093ee35b?auto=format&fit=crop&w=700&q=80'
    ], TRUE
  ),
  (
    'family-honeymoon-coastal-story', 'tourist', NULL,
    'Family & Honeymoon Coastal Story',
    'An easy-paced photo story for couples and families, with candid moments, gentle direction and time to enjoy the coast.',
    2.0, 18500.00,
    ARRAY['20 edited high-resolution images', 'Private two-hour session', 'Up to 6 guests', 'Online gallery delivered within 5 days'],
    ARRAY['07:30 AM (Morning Light)', '04:30 PM (Golden Hour)'],
    ARRAY[
      'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=700&q=80',
      'https://images.unsplash.com/photo-1518837695005-2083093ee35b?auto=format&fit=crop&w=700&q=80',
      'https://images.unsplash.com/photo-1500375592092-40eb2168fd21?auto=format&fit=crop&w=700&q=80'
    ], TRUE
  ),
  (
    'personal-coastal-photoshoot', 'tourist', NULL,
    'Personal Coastal Photoshoot',
    'A private coastal session available as an optional add-on to a Vibrantcalmness stay.',
    1.5, 9500.00,
    ARRAY['12 edited high-resolution images', 'Private 90-minute session', 'Online gallery delivered within 5 days'],
    ARRAY['07:30 AM (Morning Light)', '04:30 PM (Golden Hour)'],
    ARRAY[
      'https://images.unsplash.com/photo-1518837695005-2083093ee35b?auto=format&fit=crop&w=700&q=80',
      'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=700&q=80',
      'https://images.unsplash.com/photo-1473116763249-2faaef81ccda?auto=format&fit=crop&w=700&q=80'
    ], TRUE
  ),
  (
    'apartment-listing-shoot', 'host', NULL,
    '1–2 Bedroom Apartment Listing Shoot',
    'Bright, accurate listing photography designed to help guests understand the layout and feel of your apartment.',
    2.0, 18000.00,
    ARRAY['25 edited interior and detail photos', 'Daylight room-by-room coverage', 'Web-ready image set'],
    ARRAY['09:00 AM (Daylight)', '02:00 PM (Daylight)'],
    ARRAY[
      'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=700&q=80',
      'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=700&q=80',
      'https://images.unsplash.com/photo-1600566753086-00f18fb6b3ea?auto=format&fit=crop&w=700&q=80'
    ], TRUE
  ),
  (
    'luxury-coastal-villa-interior-twilight-shoot', 'host', NULL,
    'Luxury Coastal Villa Interior & Twilight Shoot',
    'A comprehensive villa shoot covering interiors, outdoor living spaces and blue-hour twilight details.',
    4.0, 38000.00,
    ARRAY['45 edited high-resolution photos', 'Interior and exterior coverage', 'Twilight hero image set', 'Web-ready image delivery'],
    ARRAY['02:00 PM (Daylight)', '04:30 PM (Twilight)'],
    ARRAY[
      'https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=700&q=80',
      'https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=700&q=80',
      'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=700&q=80'
    ], TRUE
  ),
  (
    'aerial-drone-walkthrough-reel', 'host', NULL,
    'Aerial Drone & Walkthrough Reel',
    'A polished visual package combining an aerial property overview with a short, guided walkthrough reel.',
    3.0, 32000.00,
    ARRAY['12 edited aerial stills', '45-second walkthrough reel', 'Property approach and outdoor coverage'],
    ARRAY['07:30 AM (Morning Light)', '04:30 PM (Golden Hour)'],
    ARRAY[
      'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=700&q=80',
      'https://images.unsplash.com/photo-1600566753086-00f18fb6b3ea?auto=format&fit=crop&w=700&q=80',
      'https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=700&q=80'
    ], TRUE
  )
ON CONFLICT (slug) DO UPDATE SET
  audience = EXCLUDED.audience,
  destination_slug = EXCLUDED.destination_slug,
  title = EXCLUDED.title,
  summary = EXCLUDED.summary,
  duration_hours = EXCLUDED.duration_hours,
  price_kes = EXCLUDED.price_kes,
  deliverables = EXCLUDED.deliverables,
  time_slots = EXCLUDED.time_slots,
  sample_images = EXCLUDED.sample_images,
  is_active = EXCLUDED.is_active;

---------------------------------------------------------------------------
-- PROPERTIES — accommodation listings (owned by a vendor)
---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS properties (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  location    TEXT NOT NULL,
  type        TEXT NOT NULL,
  price       INTEGER NOT NULL,
  blurb       TEXT NOT NULL,
  shot_by_vibrantcalmness BOOLEAN NOT NULL DEFAULT TRUE,
  vendor_id   UUID REFERENCES vendors(id),
  capacity    INTEGER,
  bedrooms    INTEGER,
  image_url   TEXT,
  destination_slug VARCHAR(120) REFERENCES destinations(slug),
  latitude    NUMERIC(9,6) CHECK (latitude BETWEEN -90 AND 90),
  longitude   NUMERIC(9,6) CHECK (longitude BETWEEN -180 AND 180),
  house_number TEXT,
  wifi_password TEXT,
  cleaner_contact TEXT,
  chef_contact TEXT,
  chef_extra_cost_note TEXT,
  vibe_tags   TEXT[] NOT NULL DEFAULT '{}',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE properties ADD COLUMN IF NOT EXISTS vibe_tags TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE properties ADD COLUMN IF NOT EXISTS shot_by_vibrantcalmness BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS latitude NUMERIC(9,6);
ALTER TABLE properties ADD COLUMN IF NOT EXISTS longitude NUMERIC(9,6);
ALTER TABLE properties ADD COLUMN IF NOT EXISTS destination_slug VARCHAR(120) REFERENCES destinations(slug);
ALTER TABLE properties ADD COLUMN IF NOT EXISTS house_number TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS wifi_password TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS cleaner_contact TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS chef_contact TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS chef_extra_cost_note TEXT;

---------------------------------------------------------------------------
-- TOURS — excursion add-ons (owned by a vendor)
---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tours (
  id          TEXT PRIMARY KEY,
  vendor_id   UUID NOT NULL REFERENCES vendors(id),
  name        TEXT NOT NULL,
  location    TEXT NOT NULL,
  type        TEXT NOT NULL DEFAULT 'Tour Add-on',
  price       INTEGER NOT NULL,
  duration    TEXT,
  activity    TEXT,
  capacity    INTEGER,
  blurb       TEXT NOT NULL,
  destination_slug VARCHAR(120) REFERENCES destinations(slug),
  latitude    NUMERIC(9,6) CHECK (latitude BETWEEN -90 AND 90),
  longitude   NUMERIC(9,6) CHECK (longitude BETWEEN -180 AND 180),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE tours ADD COLUMN IF NOT EXISTS latitude NUMERIC(9,6);
ALTER TABLE tours ADD COLUMN IF NOT EXISTS longitude NUMERIC(9,6);
ALTER TABLE tours ADD COLUMN IF NOT EXISTS destination_slug VARCHAR(120) REFERENCES destinations(slug);

CREATE INDEX IF NOT EXISTS idx_tours_activity ON tours(activity);

CREATE TABLE IF NOT EXISTS tour_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

---------------------------------------------------------------------------
-- MEDIA — photos for properties & tours
---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS media (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_type   TEXT NOT NULL CHECK (item_type IN ('property', 'tour', 'photography')),
  item_id     TEXT NOT NULL,
  url         TEXT NOT NULL,
  alt         TEXT,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE media DROP CONSTRAINT IF EXISTS media_item_type_check;
ALTER TABLE media ADD CONSTRAINT media_item_type_check
  CHECK (item_type IN ('property', 'tour', 'photography'));
CREATE TABLE IF NOT EXISTS photography_likes (
  media_id    UUID NOT NULL REFERENCES media(id) ON DELETE CASCADE,
  visitor_id  UUID NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (media_id, visitor_id)
);
CREATE TABLE IF NOT EXISTS photography_views (
  media_id    UUID NOT NULL REFERENCES media(id) ON DELETE CASCADE,
  visitor_id  UUID NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (media_id, visitor_id)
);
---------------------------------------------------------------------------
-- LISTING REVIEWS — guest ratings and comments for houses and tours
---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS listing_reviews (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_type     TEXT NOT NULL CHECK (item_type IN ('property', 'tour')),
  item_id       TEXT NOT NULL,
  reviewer_name TEXT NOT NULL CHECK (char_length(btrim(reviewer_name)) BETWEEN 1 AND 80),
  rating        SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment       TEXT NOT NULL CHECK (char_length(btrim(comment)) BETWEEN 1 AND 1200),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_listing_reviews_target
  ON listing_reviews(item_type, item_id, created_at DESC);
---------------------------------------------------------------------------
-- AVAILABILITY BLOCKS — owner marks dates an item is unavailable.
-- A block spans [start_date, end_date).
---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS availability_blocks (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_type   TEXT NOT NULL CHECK (item_type IN ('property', 'tour', 'experience', 'photography')),
  item_id     TEXT NOT NULL,
  start_date  DATE NOT NULL,
  end_date    DATE NOT NULL,
  reason      TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_date > start_date)
);
ALTER TABLE availability_blocks DROP CONSTRAINT IF EXISTS availability_blocks_item_type_check;
ALTER TABLE availability_blocks ADD CONSTRAINT availability_blocks_item_type_check
  CHECK (item_type IN ('property', 'tour', 'experience', 'photography'));

---------------------------------------------------------------------------
-- INVENTORY LOCKS — temporary holds created during checkout (10 min TTL).
---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS inventory_locks (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id  TEXT NOT NULL,
  item_type   TEXT NOT NULL CHECK (item_type IN ('property', 'tour', 'experience', 'photography')),
  item_id     TEXT NOT NULL,
  date_from   DATE NOT NULL,
  date_to     DATE NOT NULL,
  guests      INTEGER NOT NULL DEFAULT 1,
  expires_at  TIMESTAMPTZ NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (date_to > date_from)
);
ALTER TABLE inventory_locks DROP CONSTRAINT IF EXISTS inventory_locks_item_type_check;
ALTER TABLE inventory_locks ADD CONSTRAINT inventory_locks_item_type_check
  CHECK (item_type IN ('property', 'tour', 'experience', 'photography'));
CREATE INDEX IF NOT EXISTS idx_locks_session ON inventory_locks(session_id);
CREATE INDEX IF NOT EXISTS idx_locks_expires ON inventory_locks(expires_at);
CREATE INDEX IF NOT EXISTS idx_locks_item    ON inventory_locks(item_type, item_id);
---------------------------------------------------------------------------
-- BOOKINGS — legacy single-property + cart checkout bookings
---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS bookings (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_type    TEXT NOT NULL DEFAULT 'property',
  property_id  TEXT REFERENCES properties(id),
  photography_package_id INTEGER REFERENCES photography_packages(id) ON DELETE SET NULL,
  photography_audience VARCHAR(20),
  photography_location TEXT,
  photography_unit_size VARCHAR(80),
  add_photoshoot BOOLEAN NOT NULL DEFAULT FALSE,
  photoshoot_slot VARCHAR(60),
  photoshoot_fee_kes NUMERIC(10,2) NOT NULL DEFAULT 0,
  experience_id INTEGER REFERENCES experiences(id) ON DELETE SET NULL,
  scheduled_date DATE,
  time_slot    TEXT,
  guest_count  INTEGER,
  pickup_requested BOOLEAN NOT NULL DEFAULT FALSE,
  guest_location_shared BOOLEAN NOT NULL DEFAULT FALSE,
  latitude     NUMERIC(9,6) CHECK (latitude BETWEEN -90 AND 90),
  longitude    NUMERIC(9,6) CHECK (longitude BETWEEN -180 AND 180),
  idempotency_token TEXT,
  payment_option TEXT CHECK (payment_option IS NULL OR payment_option IN ('full', 'deposit')),
  amount_due_kes INTEGER,
  payment_prompt_status TEXT NOT NULL DEFAULT 'not_configured'
    CHECK (payment_prompt_status IN ('not_configured', 'sent', 'failed')),
  payment_provider_reference TEXT,
  name         TEXT NOT NULL,
  email        TEXT,
  phone        TEXT,
  check_in     DATE,
  check_out    DATE,
  guests       INTEGER NOT NULL DEFAULT 1,
  message      TEXT,
  status       TEXT NOT NULL DEFAULT 'pending_review',
  gross_total  INTEGER,
  total_kes    INTEGER NOT NULL DEFAULT 0,
  amount_paid_kes INTEGER NOT NULL DEFAULT 0,
  funds_counted BOOLEAN NOT NULL DEFAULT FALSE,
  admin_status TEXT NOT NULL DEFAULT 'pending',
  meeting_point_note TEXT,
  commission_total NUMERIC(10,2),
  net_total    NUMERIC(10,2),
  currency     TEXT NOT NULL DEFAULT 'KES',
  session_id   TEXT,
  check_in_time TIME,
  check_out_time TIME,
  confirmed_at TIMESTAMPTZ,
  scheduled_at TIMESTAMPTZ,
  approved_at TIMESTAMPTZ,
  approved_by UUID REFERENCES admins(id) ON DELETE SET NULL,
  status_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  confirmation_admin_id UUID REFERENCES admins(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (check_out IS NULL OR check_in IS NULL OR check_out > check_in),
  CHECK (email IS NOT NULL OR phone IS NOT NULL)
);
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS total_kes INTEGER NOT NULL DEFAULT 0;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS photography_package_id INTEGER REFERENCES photography_packages(id) ON DELETE SET NULL;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS photography_audience VARCHAR(20);
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS photography_location TEXT;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS photography_unit_size VARCHAR(80);
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS add_photoshoot BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS photoshoot_slot VARCHAR(60);
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS photoshoot_fee_kes NUMERIC(10,2) NOT NULL DEFAULT 0;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS amount_paid_kes INTEGER NOT NULL DEFAULT 0;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS funds_counted BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS admin_status TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS meeting_point_note TEXT;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS check_in_time TIME;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS check_out_time TIME;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS confirmed_at TIMESTAMPTZ;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS scheduled_at TIMESTAMPTZ;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS approved_by UUID REFERENCES admins(id) ON DELETE SET NULL;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS status_updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS confirmation_admin_id UUID REFERENCES admins(id) ON DELETE SET NULL;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS item_type TEXT NOT NULL DEFAULT 'property';
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS experience_id INTEGER REFERENCES experiences(id) ON DELETE SET NULL;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS scheduled_date DATE;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS time_slot TEXT;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS guest_count INTEGER;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS pickup_requested BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS guest_location_shared BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS latitude NUMERIC(9,6);
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS longitude NUMERIC(9,6);
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS idempotency_token TEXT;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS payment_option TEXT;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS amount_due_kes INTEGER;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS payment_prompt_status TEXT NOT NULL DEFAULT 'not_configured';
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS payment_provider_reference TEXT;
UPDATE bookings SET funds_counted = TRUE WHERE amount_paid_kes > 0 AND funds_counted = FALSE;
UPDATE bookings
SET admin_status = CASE
  WHEN status IN ('approved', 'confirmed', 'scheduled') THEN 'approved'
  WHEN status IN ('unavailable', 'cancelled') THEN 'rejected'
  ELSE 'pending'
END
WHERE admin_status = 'pending' AND status <> 'pending_review';
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_admin_status_check;
ALTER TABLE bookings ADD CONSTRAINT bookings_admin_status_check
  CHECK (admin_status IN ('pending', 'approved', 'rejected'));
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_status_check;
UPDATE bookings SET status = 'pending_review' WHERE status = 'pending';
ALTER TABLE bookings ALTER COLUMN status SET DEFAULT 'pending_review';
ALTER TABLE bookings ADD CONSTRAINT bookings_status_check
  CHECK (status IN ('pending_review', 'approved', 'confirmed', 'scheduled', 'unavailable', 'cancelled'));
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_total_kes_nonnegative;
ALTER TABLE bookings ADD CONSTRAINT bookings_total_kes_nonnegative CHECK (total_kes >= 0);
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_amount_paid_kes_nonnegative;
ALTER TABLE bookings ADD CONSTRAINT bookings_amount_paid_kes_nonnegative CHECK (amount_paid_kes >= 0);
CREATE INDEX IF NOT EXISTS idx_bookings_property ON bookings(property_id);
CREATE INDEX IF NOT EXISTS idx_bookings_created_at ON bookings(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bookings_session ON bookings(session_id);
---------------------------------------------------------------------------
-- BOOKING ITEMS — line items (property nights + tour tickets)
---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS booking_items (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id  UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  item_type   TEXT NOT NULL CHECK (item_type IN ('property', 'tour', 'experience', 'photography')),
  item_id     TEXT NOT NULL,
  date_from   DATE NOT NULL,
  date_to     DATE NOT NULL,
  time_from   TIME,
  time_to     TIME,
  time_slot   TEXT,
  guests      INTEGER NOT NULL DEFAULT 1,
  unit_price  INTEGER NOT NULL,
  total_price INTEGER NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE booking_items DROP CONSTRAINT IF EXISTS booking_items_item_type_check;
ALTER TABLE booking_items ADD CONSTRAINT booking_items_item_type_check
  CHECK (item_type IN ('property', 'tour', 'experience', 'photography'));
ALTER TABLE booking_items ADD COLUMN IF NOT EXISTS time_slot TEXT;
ALTER TABLE booking_items ADD COLUMN IF NOT EXISTS time_from TIME;
ALTER TABLE booking_items ADD COLUMN IF NOT EXISTS time_to TIME;
CREATE INDEX IF NOT EXISTS idx_booking_items_booking ON booking_items(booking_id);
UPDATE bookings b SET total_kes = COALESCE(
  NULLIF(b.total_kes, 0),
  NULLIF(b.gross_total, 0),
  (SELECT SUM(bi.total_price) FROM booking_items bi WHERE bi.booking_id = b.id),
  0
) WHERE b.total_kes = 0;
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_amount_paid_within_total;
ALTER TABLE bookings ADD CONSTRAINT bookings_amount_paid_within_total
  CHECK (amount_paid_kes <= total_kes);
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_item_type_check;
ALTER TABLE bookings ADD CONSTRAINT bookings_item_type_check
  CHECK (item_type IN ('property', 'tour', 'experience', 'cart', 'photography'));
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_photography_audience_check;
ALTER TABLE bookings ADD CONSTRAINT bookings_photography_audience_check
  CHECK (photography_audience IS NULL OR photography_audience IN ('tourist', 'host'));
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_photoshoot_fee_nonnegative;
ALTER TABLE bookings ADD CONSTRAINT bookings_photoshoot_fee_nonnegative
  CHECK (photoshoot_fee_kes >= 0);
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_experience_details_check;
ALTER TABLE bookings ADD CONSTRAINT bookings_experience_details_check
  CHECK (
    item_type <> 'experience'
    OR (
      experience_id IS NOT NULL AND scheduled_date IS NOT NULL AND
      guest_count IS NOT NULL AND
      time_slot IS NOT NULL AND guest_count BETWEEN 1 AND 30
    )
  );
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_pickup_coordinates_check;
ALTER TABLE bookings ADD CONSTRAINT bookings_pickup_coordinates_check
  CHECK (
    NOT pickup_requested OR (latitude IS NOT NULL AND longitude IS NOT NULL)
  );
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_location_coordinates_check;
ALTER TABLE bookings ADD CONSTRAINT bookings_location_coordinates_check
  CHECK (
    (latitude IS NULL OR latitude BETWEEN -90 AND 90) AND
    (longitude IS NULL OR longitude BETWEEN -180 AND 180)
  );
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_shared_location_coordinates_check;
ALTER TABLE bookings ADD CONSTRAINT bookings_shared_location_coordinates_check
  CHECK (
    (NOT pickup_requested AND NOT guest_location_shared)
    OR (latitude IS NOT NULL AND longitude IS NOT NULL)
  );
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_payment_details_check;
ALTER TABLE bookings ADD CONSTRAINT bookings_payment_details_check
  CHECK (
    amount_due_kes IS NULL OR (amount_due_kes > 0 AND amount_due_kes <= total_kes)
  );
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_payment_option_check;
ALTER TABLE bookings ADD CONSTRAINT bookings_payment_option_check
  CHECK (payment_option IS NULL OR payment_option IN ('full', 'deposit'));
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_payment_prompt_status_check;
ALTER TABLE bookings ADD CONSTRAINT bookings_payment_prompt_status_check
  CHECK (payment_prompt_status IN ('not_configured', 'sent', 'failed'));
CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_idempotency_token
  ON bookings(idempotency_token) WHERE idempotency_token IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_bookings_experience_slot
  ON bookings(experience_id, scheduled_date, time_slot, status)
  WHERE item_type = 'experience';

CREATE TABLE IF NOT EXISTS booking_payments (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id   UUID NOT NULL REFERENCES bookings(id),
  amount_kes   INTEGER NOT NULL CHECK (amount_kes > 0),
  payment_kind TEXT NOT NULL CHECK (payment_kind IN ('deposit', 'full', 'balance', 'refund')),
  method       TEXT NOT NULL CHECK (char_length(btrim(method)) BETWEEN 1 AND 40),
  reference    TEXT CHECK (reference IS NULL OR char_length(reference) <= 120),
  notes        TEXT CHECK (notes IS NULL OR char_length(notes) <= 1000),
  created_by_admin_id UUID REFERENCES admins(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE booking_payments ADD COLUMN IF NOT EXISTS created_by_admin_id UUID REFERENCES admins(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_booking_payments_booking
  ON booking_payments(booking_id, created_at DESC);

---------------------------------------------------------------------------
-- VENDOR EARNINGS — per-vendor gross / commission / net per booking.
---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS vendor_earnings (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id        UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  vendor_id         UUID NOT NULL REFERENCES vendors(id),
  gross_amount      INTEGER NOT NULL,
  commission_amount NUMERIC(10,2) NOT NULL,
  net_amount        NUMERIC(10,2) NOT NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_vendor_earnings_vendor  ON vendor_earnings(vendor_id);
CREATE INDEX IF NOT EXISTS idx_vendor_earnings_booking ON vendor_earnings(booking_id);
---------------------------------------------------------------------------
-- SEED DATA — vendors
---------------------------------------------------------------------------
INSERT INTO vendors (id, name, email, phone, role, commission_rate, api_token) VALUES
  ('11111111-1111-1111-1111-111111111111', 'Coastal Stays Ltd', 'hosts@vibrantcalmness.ke',  '0711 000 001', 'host', 0.15, encode(gen_random_bytes(32), 'hex')),
  ('22222222-2222-2222-2222-222222222222', 'Inland Safaris KE', 'inland@vibrantcalmness.ke', '0722 000 002', 'guide', 0.15, encode(gen_random_bytes(32), 'hex')),
  ('33333333-3333-3333-3333-333333333333', 'Rift Adventures',   'rift@vibrantcalmness.ke',   '0733 000 003', 'guide', 0.15, encode(gen_random_bytes(32), 'hex'))
ON CONFLICT (id) DO NOTHING;

UPDATE vendors SET api_token = encode(gen_random_bytes(32), 'hex')
WHERE api_token IN ('tok_host_coastal', 'tok_guide_inland', 'tok_guide_rift');

INSERT INTO commodities (id, vendor_id, name, category, description, price_kes) VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', '11111111-1111-1111-1111-111111111111', 'Coastal Welcome Basket', 'Local favourites', 'A welcome hamper with Kenyan tea, coffee and coastal treats.', 450),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', '22222222-2222-2222-2222-222222222222', 'Mida Creek Kayak Experience', 'Experiences', 'A guided paddle through the mangroves of Mida Creek.', 6000),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3', '33333333-3333-3333-3333-333333333333', 'Mombasa Old Town Walk', 'Experiences', 'Discover Swahili architecture and stories from Old Town.', 4500),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4', '11111111-1111-1111-1111-111111111111', 'Beach Essentials Kit', 'Local favourites', 'A reusable bottle, reef-safe sun care and a beach tote.', 1250)
ON CONFLICT (id) DO NOTHING;

---------------------------------------------------------------------------
-- SEED DATA — properties (Coastal Stays Ltd host vendor)
---------------------------------------------------------------------------
INSERT INTO properties (id, vendor_id, name, location, type, price, blurb, capacity, bedrooms) VALUES
  ('shz-01', '11111111-1111-1111-1111-111111111111', 'Shanzu Breeze Studio',     'Shanzu', 'Studio',  4500,  'A cosy bedsitter two minutes'' walk from the water, close to Nyali and the city.', 2, 1),
  ('shz-02', '11111111-1111-1111-1111-111111111111', 'Shanzu Palms Apartment',   'Shanzu', '1-3 Bedroom Apartment', 8000,  'Two-bedroom apartment with a full kitchen and a shared pool, ideal for a small family.', 4, 2),
  ('wtm-01', '11111111-1111-1111-1111-111111111111', 'Watamu Reef Cottage',      'Watamu', 'Studio',  5500,  'A quiet self-contained cottage a short walk from the marine park entrance.', 2, 0),
  ('wtm-02', '11111111-1111-1111-1111-111111111111', 'Mida Creekside Villa',     'Watamu', 'Luxury Villa',   18000, 'Private three-bedroom villa on the creek, with its own boat jetty and garden.', 6, 3),
  ('dia-01', '11111111-1111-1111-1111-111111111111', 'Diani Beachfront 3-Bed',   'Diani',  '1-3 Bedroom Apartment', 12000, 'Three bedrooms, steps from the sand, walking distance to the main strip.', 4, 3),
  ('dia-02', '11111111-1111-1111-1111-111111111111', 'Diani Palm Villa',         'Diani',  'Luxury Villa',   22000, 'A gated four-bedroom villa with a private pool, built for groups.', 8, 4),
  ('mbs-01', '11111111-1111-1111-1111-111111111111', 'Mombasa Bahari Suites',    'Mombasa', '1-3 Bedroom Apartment', 11000, 'Two-bedroom apartment on the seafront road in Nyali, walking distance to the beach.', 4, 2),
  ('mbs-02', '11111111-1111-1111-1111-111111111111', 'Old Town Studio',          'Mombasa', 'Studio', 6500,  'A self-contained studio in the heart of Mombasa''s UNESCO Old Town.', 2, 0),
  ('nvs-01', '11111111-1111-1111-1111-111111111111', 'Naivasha Sopa Lodge',      'Naivasha', 'Luxury Villa', 19500, 'A four-bedroom lakeside villa with panoramic views over the escarpment and hippo pools.', 8, 4),
  ('nvs-02', '11111111-1111-1111-1111-111111111111', 'Lakeside Cottage',         'Naivasha', 'Studio', 5500,  'A cosy one-bedroom cottage with a private deck, perfect for a quiet retreat.', 2, 1)
ON CONFLICT (id) DO NOTHING;

UPDATE properties p
SET destination_slug = d.slug
FROM destinations d
WHERE p.destination_slug IS NULL
  AND (
    lower(regexp_replace(btrim(p.location), '[[:space:]–—]+', '-', 'g')) = d.slug
    OR (d.slug = 'mombasa-malindi-highway' AND lower(btrim(p.location)) = 'mombasa')
  );
CREATE INDEX IF NOT EXISTS idx_properties_destination_slug ON properties(destination_slug);
CREATE INDEX IF NOT EXISTS idx_properties_vibe_tags ON properties USING GIN (vibe_tags);

UPDATE properties SET vibe_tags = CASE id
  WHEN 'shz-01' THEN ARRAY['Quiet Creek & Mangroves', 'Golden-Hour Portrait Spots']
  WHEN 'shz-02' THEN ARRAY['White-Sand Beachfront', 'Golden-Hour Portrait Spots']
  WHEN 'wtm-01' THEN ARRAY['Coral Reef & Snorkeling', 'White-Sand Beachfront']
  WHEN 'wtm-02' THEN ARRAY['Quiet Creek & Mangroves', 'Golden-Hour Portrait Spots']
  WHEN 'dia-01' THEN ARRAY['White-Sand Beachfront', 'Golden-Hour Portrait Spots']
  WHEN 'dia-02' THEN ARRAY['White-Sand Beachfront', 'Coral Reef & Snorkeling']
  ELSE vibe_tags
END
WHERE id IN ('shz-01', 'shz-02', 'wtm-01', 'wtm-02', 'dia-01', 'dia-02');

UPDATE experiences SET vibe_tags = CASE slug
  WHEN 'mida-creek-sunset-boat-boardwalk' THEN ARRAY['Quiet Creek & Mangroves', 'Golden-Hour Portrait Spots']
  WHEN 'diani-coral-reef-snorkeling-dolphin-trip' THEN ARRAY['Coral Reef & Snorkeling', 'White-Sand Beachfront']
  WHEN 'shanzu-old-town-fort-jesus-heritage-walk' THEN ARRAY['Golden-Hour Portrait Spots']
  WHEN 'watamu-reef-and-turtle-conservation' THEN ARRAY['Coral Reef & Snorkeling', 'White-Sand Beachfront']
  WHEN 'diani-swahili-breakfast-and-beach-wellness' THEN ARRAY['White-Sand Beachfront']
  WHEN 'shanzu-bamburi-coast-and-market-walk' THEN ARRAY['White-Sand Beachfront']
  ELSE vibe_tags
END
WHERE slug IN (
  'mida-creek-sunset-boat-boardwalk',
  'diani-coral-reef-snorkeling-dolphin-trip',
  'shanzu-old-town-fort-jesus-heritage-walk',
  'watamu-reef-and-turtle-conservation',
  'diani-swahili-breakfast-and-beach-wellness',
  'shanzu-bamburi-coast-and-market-walk'
);

UPDATE photography_packages SET
  destination_slug = CASE slug
    WHEN 'golden-hour-beach-reef-portrait-session' THEN 'diani'
    ELSE destination_slug
  END,
  vibe_tags = CASE slug
    WHEN 'golden-hour-beach-reef-portrait-session' THEN ARRAY['Golden-Hour Portrait Spots', 'White-Sand Beachfront']
    WHEN 'mida-creek-sunset-boardwalk-editorial-shoot' THEN ARRAY['Quiet Creek & Mangroves', 'Golden-Hour Portrait Spots']
    ELSE vibe_tags
  END
WHERE slug IN ('golden-hour-beach-reef-portrait-session', 'mida-creek-sunset-boardwalk-editorial-shoot');

UPDATE properties SET
  house_number = COALESCE(house_number, CASE id
    WHEN 'shz-01' THEN 'Breeze Court, Unit 04'
    WHEN 'shz-02' THEN 'Palm Residence, Apartment 2B'
    WHEN 'wtm-01' THEN 'Reef Cottage, House 7'
    WHEN 'wtm-02' THEN 'Mida Creek Villas, Villa 3'
    WHEN 'dia-01' THEN 'Diani Sands, House 12'
    WHEN 'dia-02' THEN 'Palm Grove Estate, Villa 8'
    WHEN 'mbs-01' THEN 'Bahari Suites, Apartment 5C'
    WHEN 'mbs-02' THEN 'Old Town Court, Studio 2'
  END),
  wifi_password = COALESCE(wifi_password, CASE id
    WHEN 'shz-01' THEN 'BreezeGuest2026'
    WHEN 'shz-02' THEN 'PalmGuest2026'
    WHEN 'wtm-01' THEN 'ReefGuest2026'
    WHEN 'wtm-02' THEN 'MidaGuest2026'
    WHEN 'dia-01' THEN 'DianiGuest2026'
    WHEN 'dia-02' THEN 'PalmVilla2026'
    WHEN 'mbs-01' THEN 'BahariGuest2026'
    WHEN 'mbs-02' THEN 'OldTownGuest2026'
  END),
  cleaner_contact = COALESCE(cleaner_contact, CASE id
    WHEN 'shz-01' THEN '+254 711 000 011'
    WHEN 'shz-02' THEN '+254 711 000 012'
    WHEN 'wtm-01' THEN '+254 711 000 013'
    WHEN 'wtm-02' THEN '+254 711 000 014'
    WHEN 'dia-01' THEN '+254 711 000 015'
    WHEN 'dia-02' THEN '+254 711 000 016'
    WHEN 'mbs-01' THEN '+254 711 000 017'
    WHEN 'mbs-02' THEN '+254 711 000 018'
  END),
  chef_contact = COALESCE(chef_contact, CASE id
    WHEN 'shz-01' THEN '+254 722 000 011'
    WHEN 'shz-02' THEN '+254 722 000 012'
    WHEN 'wtm-01' THEN '+254 722 000 013'
    WHEN 'wtm-02' THEN '+254 722 000 014'
    WHEN 'dia-01' THEN '+254 722 000 015'
    WHEN 'dia-02' THEN '+254 722 000 016'
    WHEN 'mbs-01' THEN '+254 722 000 017'
    WHEN 'mbs-02' THEN '+254 722 000 018'
  END),
  chef_extra_cost_note = COALESCE(chef_extra_cost_note, 'Private chef service is available on request at an additional cost; agree the menu and price directly before service.')
WHERE id IN ('shz-01', 'shz-02', 'wtm-01', 'wtm-02', 'dia-01', 'dia-02', 'mbs-01', 'mbs-02');

---------------------------------------------------------------------------
-- SEED DATA — tours (guides)
---------------------------------------------------------------------------
INSERT INTO tours (id, vendor_id, name, location, type, price, duration, activity, capacity, blurb) VALUES
  ('ntr-01', '22222222-2222-2222-2222-222222222222', 'Naivasha Crescent Island Safari', 'Naivasha', 'Tour Add-on', 8500, 'Full day', 'Guided Wildlife Safaris', 12, 'A boat ride and guided walking safari on Crescent Island, home to hippos, giraffes and buffalo.'),
  ('ntr-02', '22222222-2222-2222-2222-222222222222', 'Lake Naivasha Bike & Bird',        'Naivasha', 'Tour Add-on', 5500, 'Half day', 'Guided Wildlife Safaris', 8, 'Mountain-bike tour along the lake shore spotting 400+ bird species.'),
  ('mbs-03', '33333333-3333-3333-3333-333333333333', 'Mombasa Old Town Walking Tour',    'Mombasa',  'Tour Add-on', 4500, 'Half day', 'Cultural & Historical Tours', 15, 'Explore Swahili architecture, the Old Port and Mombasa''s famous tusks with a local guide.'),
  ('mbs-04', '33333333-3333-3333-3333-333333333333', 'Shimba Hills Day Trip',            'Mombasa',  'Tour Add-on', 9500, 'Full day', 'Guided Wildlife Safaris', 10, 'A full-day trip to Shimba Hills National Park: waterfalls, elephants and coastal views.'),
  ('kyc-01', '22222222-2222-2222-2222-222222222222', 'Mida Creek Kayak & Canoe',     'Watamu',  'Tour Add-on', 6000,  'Half day', 'Kayaking & Canoeing', 8, 'Paddle through Mida Creek''s mangroves at dawn, past birdlife and sleepy crab colonies.'),
  ('sft-01', '22222222-2222-2222-2222-222222222222', 'Watamu Deep Sea Sport Fishing', 'Watamu',  'Tour Add-on', 12500, 'Full day', 'Sport Fishing Trips', 6, 'Charter a boat for tuna, marlin and sailfish off the Watamu banks — tackle and crew included.'),
  ('spd-01', '33333333-3333-3333-3333-333333333333', 'Diani Lagoon Speedboat Cruise', 'Diani',   'Tour Add-on', 7000,  'Half day', 'Speedboat & Cruise Rides', 10, 'Hair-raising lagoon run with stops at the sandbar and glass-bottom sightseeing.'),
  ('snk-01', '22222222-2222-2222-2222-222222222222', 'Watamu Marine Park Snorkeling', 'Watamu',  'Tour Add-on', 5000,  'Half day', 'Snorkeling & Scuba Diving', 12, 'Guided snorkel over protected coral gardens teeming with reef fish and green turtles.'),
  ('jet-01', '33333333-3333-3333-3333-333333333333', 'Nyali Jet Ski & Water Sports',  'Mombasa', 'Tour Add-on', 6500,  'Half day', 'Jet Skiing & Water Sports', 4, 'Jet-ski along the Nyali reef line, plus banana-boat and ringo rides for the group.'),
  ('dhow-01', '22222222-2222-2222-2222-222222222222', 'Mombasa Sunset Dhow Cruise',   'Mombasa', 'Tour Add-on', 5500,  'Half day', 'Sunset Dhow Cruises', 15, 'Glide past Old Town aboard a traditional dhow as the sun sinks behind Fort Jesus.')
ON CONFLICT (id) DO NOTHING;

UPDATE tours t
SET destination_slug = d.slug
FROM destinations d
WHERE t.destination_slug IS NULL
  AND (
    lower(regexp_replace(btrim(t.location), '[[:space:]–—]+', '-', 'g')) = d.slug
    OR (d.slug = 'mombasa-malindi-highway' AND lower(btrim(t.location)) = 'mombasa')
  );
CREATE INDEX IF NOT EXISTS idx_tours_destination_slug ON tours(destination_slug);

INSERT INTO tour_activities (name)
SELECT DISTINCT activity FROM tours WHERE activity IS NOT NULL AND btrim(activity) <> ''
ON CONFLICT (name) DO NOTHING;