-- Local discovery: verified badge, wholesale/retail, city tiers, new categories and monthly material rates.
ALTER TABLE seo_cities ADD COLUMN tier SMALLINT NOT NULL DEFAULT 2 CHECK (tier IN (1, 2));  -- 1 = metro, may get area pages

ALTER TABLE seo_listings
  ADD COLUMN verified_at TIMESTAMPTZ,  -- set by Super Admin after checking the shop; shows the Verified badge
  ADD COLUMN trade_types TEXT[] NOT NULL DEFAULT '{}' CHECK (trade_types <@ ARRAY['retail','wholesale']);

INSERT INTO categories (code, name, sort, seo_slug, name_hi, shops_label, shops_label_hi) VALUES
 ('cement', 'Cement & building material', 13, 'cement-shops', 'सीमेंट और बिल्डिंग मटेरियल', 'Cement & building material shops', 'सीमेंट और बिल्डिंग मटेरियल की दुकानें'),
 ('steel',  'Steel & TMT bars',           14, 'steel-shops',  'स्टील और सरिया',              'Steel & TMT bar shops',            'स्टील और सरिया की दुकानें'),
 ('glass',  'Glass & mirrors',            15, 'glass-shops',  'काँच और शीशा',                'Glass shops',                      'काँच की दुकानें')
ON CONFLICT (code) DO NOTHING;

INSERT INTO brands (slug, name, categories, sort) VALUES
 ('ultratech-cement','UltraTech Cement','{cement}',100), ('ambuja-cement','Ambuja Cement','{cement}',101),
 ('acc-cement','ACC Cement','{cement}',102), ('shree-cement','Shree Cement','{cement}',103),
 ('tata-tiscon','Tata Tiscon','{steel}',110), ('jsw-neosteel','JSW Neosteel','{steel}',111), ('kamdhenu','Kamdhenu','{steel}',112),
 ('saint-gobain','Saint-Gobain','{glass}',120), ('asahi-glass','AIS (Asahi India Glass)','{glass}',121)
ON CONFLICT DO NOTHING;

-- Indicative prices, uploaded about once a month from Super Admin. The website shows the newest date per city and material.
CREATE TABLE material_rates (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  city_slug   VARCHAR(40) NOT NULL REFERENCES seo_cities(slug),
  material    VARCHAR(12) NOT NULL CHECK (material IN ('cement', 'plywood', 'paint', 'steel')),
  brand       VARCHAR(80) NOT NULL,
  spec        VARCHAR(80) NOT NULL,          -- OPC 43, PPC, 18 mm BWP
  unit        VARCHAR(30) NOT NULL,          -- per bag, per sq. ft.
  price_min   NUMERIC(12,2) NOT NULL CHECK (price_min > 0),
  price_max   NUMERIC(12,2) NOT NULL,
  as_of       DATE NOT NULL,
  source      VARCHAR(200),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (price_max >= price_min),
  UNIQUE (city_slug, material, brand, spec, unit, as_of)
);
CREATE INDEX material_rates_page ON material_rates (city_slug, material, as_of DESC);
UPDATE categories SET sort = 99 WHERE code = 'other';
