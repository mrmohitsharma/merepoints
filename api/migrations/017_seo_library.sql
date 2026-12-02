-- Local shop SEO library: public shop profiles and city / area / category / brand pages, built as static HTML.
--
-- A listing is the public page of a shop. It is either linked to a Mere Points shop (member) or stands alone
-- (an unlisted shop that Super Admin added by hand or by CSV; it can later be claimed). Only 'published'
-- listings go on the website. Text is written by people (no AI): shop bio in English and Hindi.
-- City / category / area pages are built from these listings plus the intro text below.

CREATE TABLE seo_cities (
  slug      VARCHAR(40) PRIMARY KEY,
  name      TEXT NOT NULL,
  name_hi   TEXT NOT NULL,
  state     TEXT NOT NULL,
  state_hi  TEXT NOT NULL,
  intro     TEXT,          -- optional paragraph on the city hub page
  intro_hi  TEXT,
  active    BOOLEAN NOT NULL DEFAULT TRUE,
  sort      SMALLINT NOT NULL DEFAULT 0
);

CREATE TABLE seo_areas (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  city_slug  VARCHAR(40) NOT NULL REFERENCES seo_cities(slug),
  slug       VARCHAR(60) NOT NULL CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name       TEXT NOT NULL,
  name_hi    TEXT NOT NULL,
  active     BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (city_slug, slug)
);

ALTER TABLE categories
  ADD COLUMN seo_slug        VARCHAR(40) UNIQUE,   -- plywood-shops
  ADD COLUMN name_hi         TEXT,
  ADD COLUMN shops_label     TEXT,                 -- "Plywood shops"
  ADD COLUMN shops_label_hi  TEXT;                 -- "प्लाइवुड की दुकानें"

CREATE TABLE brands (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug        VARCHAR(60) NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name        TEXT NOT NULL,
  categories  VARCHAR(20)[] NOT NULL DEFAULT '{}',
  active      BOOLEAN NOT NULL DEFAULT TRUE,
  sort        SMALLINT NOT NULL DEFAULT 100
);

CREATE TYPE listing_status AS ENUM ('draft', 'published', 'hidden');

CREATE TABLE seo_listings (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug             VARCHAR(90) NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  shop_id          BIGINT UNIQUE REFERENCES shops(id),      -- set = a Mere Points shop
  status           listing_status NOT NULL DEFAULT 'draft',
  name             TEXT NOT NULL,
  name_hi          TEXT,
  city_slug        VARCHAR(40) NOT NULL REFERENCES seo_cities(slug),
  area_id          BIGINT REFERENCES seo_areas(id),
  address_line     TEXT NOT NULL,
  landmark         TEXT,
  pincode          VARCHAR(6) CHECK (pincode ~ '^[1-9][0-9]{5}$'),
  lat              DOUBLE PRECISION CHECK (lat BETWEEN -90 AND 90),
  lng              DOUBLE PRECISION CHECK (lng BETWEEN -180 AND 180),
  phone            VARCHAR(15),                             -- shown only for member shops; kept for claiming
  categories       VARCHAR(20)[] NOT NULL CHECK (cardinality(categories) > 0),
  brand_ids        BIGINT[] NOT NULL DEFAULT '{}',
  services         TEXT[] NOT NULL DEFAULT '{}',
  hours            TEXT,                                     -- "Mon–Sat 9:30 am – 8:30 pm, Sunday closed"
  bio              TEXT,
  bio_hi           TEXT,
  photos           TEXT[] NOT NULL DEFAULT '{}',
  google_place_id  VARCHAR(300),
  google_maps_url  TEXT,
  since_year       SMALLINT CHECK (since_year BETWEEN 1900 AND 2100),
  source           TEXT NOT NULL DEFAULT 'admin',           -- admin | csv | member
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  published_at     TIMESTAMPTZ
);
CREATE INDEX seo_listings_city ON seo_listings (city_slug, status);
CREATE INDEX seo_listings_cats ON seo_listings USING gin (categories);

-- Hand-written intro / FAQ for any public page, keyed by its path without language: "jaipur", "jaipur/plywood-shops",
-- "jaipur/malviya-nagar/plywood-shops", "jaipur/brands/century-ply". Pages without one use text built from the data.
CREATE TABLE seo_page_texts (
  page_key   VARCHAR(200) PRIMARY KEY,
  intro      TEXT,
  intro_hi   TEXT,
  faq        JSONB NOT NULL DEFAULT '[]',     -- [{q, a, qHi, aHi}]
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Reviews: only customers who earned points on a bill at that shop can write one. One review per customer per shop.
CREATE TABLE shop_reviews (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  shop_id     BIGINT NOT NULL REFERENCES shops(id),
  customer_id BIGINT NOT NULL REFERENCES customers(user_id),
  rating      SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body        TEXT CHECK (char_length(body) <= 600),
  hidden      BOOLEAN NOT NULL DEFAULT FALSE,
  hidden_reason TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (shop_id, customer_id)
);
CREATE INDEX shop_reviews_shop ON shop_reviews (shop_id, created_at DESC) WHERE NOT hidden;

-- "Claim this shop": a shop that registers from its public page carries the listing it claims; approval links them.
ALTER TABLE shops ADD COLUMN claim_listing_id BIGINT REFERENCES seo_listings(id);

-- Each "Publish website" press from Super Admin.
CREATE TABLE seo_publishes (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  admin_id    BIGINT REFERENCES admin_users(id),
  ok          BOOLEAN NOT NULL,
  message     TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- starting data (edit in Super Admin)
INSERT INTO seo_cities (slug, name, name_hi, state, state_hi, sort) VALUES
 ('jaipur', 'Jaipur', 'जयपुर', 'Rajasthan', 'राजस्थान', 1),
 ('ajmer', 'Ajmer', 'अजमेर', 'Rajasthan', 'राजस्थान', 2);

INSERT INTO seo_areas (city_slug, slug, name, name_hi) VALUES
 ('jaipur','malviya-nagar','Malviya Nagar','मालवीय नगर'), ('jaipur','vaishali-nagar','Vaishali Nagar','वैशाली नगर'),
 ('jaipur','mansarovar','Mansarovar','मानसरोवर'), ('jaipur','jagatpura','Jagatpura','जगतपुरा'),
 ('jaipur','tonk-road','Tonk Road','टोंक रोड'), ('jaipur','sanganer','Sanganer','सांगानेर'),
 ('jaipur','sitapura','Sitapura','सीतापुरा'), ('jaipur','pratap-nagar','Pratap Nagar','प्रताप नगर'),
 ('jaipur','jhotwara','Jhotwara','झोटवाड़ा'), ('jaipur','sikar-road','Sikar Road','सीकर रोड'),
 ('jaipur','vki-area','Vishwakarma Industrial Area (VKI)','विश्वकर्मा इंडस्ट्रियल एरिया (वीकेआई)'),
 ('jaipur','ajmer-road','Ajmer Road','अजमेर रोड'), ('jaipur','bhankrota','Bhankrota','भांकरोटा'),
 ('jaipur','c-scheme','C-Scheme','सी-स्कीम'), ('jaipur','raja-park','Raja Park','राजा पार्क'),
 ('jaipur','tilak-nagar','Tilak Nagar','तिलक नगर'), ('jaipur','bani-park','Bani Park','बनी पार्क'),
 ('jaipur','shastri-nagar','Shastri Nagar','शास्त्री नगर'), ('jaipur','vidhyadhar-nagar','Vidhyadhar Nagar','विद्याधर नगर'),
 ('jaipur','murlipura','Murlipura','मुरलीपुरा'), ('jaipur','gopalpura','Gopalpura','गोपालपुरा'),
 ('jaipur','durgapura','Durgapura','दुर्गापुरा'), ('jaipur','sodala','Sodala','सोडाला'),
 ('jaipur','khatipura','Khatipura','खातीपुरा'), ('jaipur','civil-lines','Civil Lines','सिविल लाइंस'),
 ('jaipur','chandpole','Chandpole','चांदपोल'), ('jaipur','kishanpole-bazar','Kishanpole Bazar','किशनपोल बाज़ार'),
 ('jaipur','johari-bazar','Johari Bazar','जौहरी बाज़ार'), ('jaipur','mi-road','MI Road','एमआई रोड'),
 ('jaipur','jawahar-nagar','Jawahar Nagar','जवाहर नगर'), ('jaipur','adarsh-nagar','Adarsh Nagar','आदर्श नगर'),
 ('jaipur','amer-road','Amer Road','आमेर रोड'), ('jaipur','kalwar-road','Kalwar Road','कालवाड़ रोड'),
 ('jaipur','agra-road','Agra Road','आगरा रोड'), ('jaipur','sirsi-road','Sirsi Road','सिरसी रोड'),
 ('jaipur','niwaru-road','Niwaru Road','निवारू रोड'), ('jaipur','heerapura','Heerapura','हीरापुरा'),
 ('ajmer','vaishali-nagar','Vaishali Nagar','वैशाली नगर'), ('ajmer','kutchery-road','Kutchery Road','कचहरी रोड'),
 ('ajmer','naya-bazar','Naya Bazar','नया बाज़ार'), ('ajmer','madar-gate','Madar Gate','मदार गेट'),
 ('ajmer','kesarganj','Kesarganj','केसरगंज'), ('ajmer','diggi-bazar','Diggi Bazar','डिग्गी बाज़ार'),
 ('ajmer','pushkar-road','Pushkar Road','पुष्कर रोड'), ('ajmer','beawar-road','Beawar Road','ब्यावर रोड'),
 ('ajmer','jaipur-road','Jaipur Road','जयपुर रोड'), ('ajmer','christian-ganj','Christian Ganj','क्रिश्चियन गंज'),
 ('ajmer','adarsh-nagar','Adarsh Nagar','आदर्श नगर'), ('ajmer','panchsheel-nagar','Panchsheel Nagar','पंचशील नगर'),
 ('ajmer','shastri-nagar','Shastri Nagar','शास्त्री नगर'), ('ajmer','makhupura','Makhupura','माखुपुरा'),
 ('ajmer','paltan-bazar','Paltan Bazar','पलटन बाज़ार'), ('ajmer','hathi-bhata','Hathi Bhata','हाथी भाटा'),
 ('ajmer','ramganj','Ramganj','रामगंज'), ('ajmer','nasirabad-road','Nasirabad Road','नसीराबाद रोड'),
 ('ajmer','foy-sagar-road','Foy Sagar Road','फॉय सागर रोड');

UPDATE categories c SET seo_slug = v.slug, name_hi = v.name_hi, shops_label = v.label, shops_label_hi = v.label_hi
  FROM (VALUES
   ('plywood','plywood-shops','प्लाइवुड और बोर्ड','Plywood shops','प्लाइवुड की दुकानें'),
   ('laminates','laminate-shops','लैमिनेट और विनियर','Laminate & veneer shops','लैमिनेट और विनियर की दुकानें'),
   ('hardware','hardware-shops','हार्डवेयर और फिटिंग','Hardware shops','हार्डवेयर की दुकानें'),
   ('adhesives','adhesive-shops','एडहेसिव','Adhesive shops','एडहेसिव (फेविकोल आदि) की दुकानें'),
   ('paints','paint-shops','पेंट','Paint shops','पेंट की दुकानें'),
   ('tiles','tile-shops','टाइल्स और मार्बल','Tile & marble shops','टाइल्स और मार्बल की दुकानें'),
   ('sanitary','sanitary-shops','सैनिटरी और बाथ','Sanitary ware shops','सैनिटरी सामान की दुकानें'),
   ('plumbing','plumbing-shops','प्लंबिंग पाइप','Plumbing & pipe shops','प्लंबिंग और पाइप की दुकानें'),
   ('electrical','electrical-shops','इलेक्ट्रिकल','Electrical shops','इलेक्ट्रिकल की दुकानें'),
   ('lights','lights-and-fans-shops','लाइट और पंखे','Lights & fans shops','लाइट और पंखे की दुकानें'),
   ('furniture','furniture-and-interior-shops','फ़र्नीचर और इंटीरियर','Furniture & interior shops','फ़र्नीचर और इंटीरियर की दुकानें'),
   ('other','building-material-shops','अन्य','Building material shops','बिल्डिंग मटेरियल की दुकानें')
  ) AS v(code, slug, name_hi, label, label_hi)
 WHERE c.code = v.code;

INSERT INTO brands (slug, name, categories, sort) VALUES
 ('century-ply','Century Ply','{plywood,laminates}',1), ('greenply','Greenply','{plywood}',2), ('kitply','Kitply','{plywood}',3),
 ('archidply','Archidply','{plywood}',4), ('austin-ply','Austin Ply','{plywood}',5), ('duroply','Duroply','{plywood}',6),
 ('greenpanel','Greenpanel','{plywood}',7), ('action-tesa','Action TESA','{plywood}',8),
 ('merino','Merino','{laminates}',10), ('greenlam','Greenlam','{laminates}',11), ('royale-touche','Royale Touche','{laminates}',12),
 ('stylam','Stylam','{laminates}',13), ('virgo-laminates','Virgo Laminates','{laminates}',14),
 ('hettich','Hettich','{hardware}',20), ('hafele','Häfele','{hardware}',21), ('ebco','Ebco','{hardware}',22),
 ('godrej-locks','Godrej Locks','{hardware}',23), ('dorset','Dorset','{hardware}',24), ('ozone','Ozone','{hardware}',25),
 ('fevicol','Fevicol','{adhesives}',30), ('jivanjor','Jivanjor','{adhesives}',31), ('araldite','Araldite','{adhesives}',32),
 ('asian-paints','Asian Paints','{paints}',40), ('berger','Berger Paints','{paints}',41), ('nerolac','Kansai Nerolac','{paints}',42),
 ('dulux','Dulux','{paints}',43), ('indigo-paints','Indigo Paints','{paints}',44), ('nippon-paint','Nippon Paint','{paints}',45),
 ('birla-opus','Birla Opus','{paints}',46), ('jsw-paints','JSW Paints','{paints}',47),
 ('kajaria','Kajaria','{tiles}',50), ('somany','Somany','{tiles}',51), ('johnson-tiles','H&R Johnson','{tiles}',52),
 ('nitco','Nitco','{tiles}',53), ('orientbell','Orientbell','{tiles}',54), ('simpolo','Simpolo','{tiles}',55),
 ('jaquar','Jaquar','{sanitary}',60), ('hindware','Hindware','{sanitary}',61), ('cera','Cera','{sanitary}',62),
 ('parryware','Parryware','{sanitary}',63), ('kohler','Kohler','{sanitary}',64),
 ('supreme-pipes','Supreme Pipes','{plumbing}',70), ('astral-pipes','Astral Pipes','{plumbing}',71), ('finolex-pipes','Finolex Pipes','{plumbing}',72),
 ('prince-pipes','Prince Pipes','{plumbing}',73), ('ashirvad','Ashirvad','{plumbing}',74),
 ('havells','Havells','{electrical,lights}',80), ('polycab','Polycab','{electrical}',81), ('anchor','Anchor by Panasonic','{electrical}',82),
 ('legrand','Legrand','{electrical}',83), ('finolex-cables','Finolex Cables','{electrical}',84), ('kei','KEI','{electrical}',85),
 ('schneider','Schneider Electric','{electrical}',86), ('gm-modular','GM Modular','{electrical}',87),
 ('philips','Philips','{lights}',90), ('syska','Syska','{lights}',91), ('wipro-lighting','Wipro Lighting','{lights}',92),
 ('crompton','Crompton','{lights}',93), ('bajaj','Bajaj','{lights}',94), ('orient','Orient Electric','{lights}',95),
 ('atomberg','Atomberg','{lights}',96);
