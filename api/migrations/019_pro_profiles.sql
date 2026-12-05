-- Service provider ("Pro") profiles: tradespeople listed per city, shop recommendations and website enquiries.
-- Every contact on the website goes through Mere Points: a person's own number is never published.

ALTER TABLE seo_cities ADD COLUMN nearby VARCHAR(40)[] NOT NULL DEFAULT '{}';  -- cross-links; empty = same state
ALTER TABLE seo_listings ADD COLUMN main_category VARCHAR(20);                  -- decides the shop page link

-- New work types (also offered at app sign-up).
INSERT INTO professions (code, name, name_hi, sort, icon) VALUES
 ('ac_repair', 'AC repair & service', 'एसी रिपेयर', 14, '❄️'),
 ('ro_repair', 'RO repair & service', 'आरओ रिपेयर', 15, '🚰'),
 ('waterproofing', 'Waterproofing contractor', 'वॉटरप्रूफिंग', 16, '💧'),
 ('pest_control', 'Pest control & anti-termite', 'पेस्ट कंट्रोल', 17, '🐜')
ON CONFLICT (code) DO NOTHING;

CREATE TABLE trades (
  slug           VARCHAR(40) PRIMARY KEY CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name           TEXT NOT NULL,          -- plural: "Painters"
  singular       TEXT NOT NULL,          -- "Painter"
  schema_type    VARCHAR(40) NOT NULL,   -- schema.org business type
  shop_category  VARCHAR(20) NOT NULL REFERENCES categories(code),
  work_code      TEXT NOT NULL REFERENCES professions(code),
  sort           SMALLINT NOT NULL DEFAULT 0,
  active         BOOLEAN NOT NULL DEFAULT TRUE
);
INSERT INTO trades (slug, name, singular, schema_type, shop_category, work_code, sort) VALUES
 ('painters', 'Painters', 'Painter', 'HousePainter', 'paints', 'painter', 1),
 ('carpenters', 'Carpenters', 'Carpenter', 'GeneralContractor', 'plywood', 'carpenter', 2),
 ('plumbers', 'Plumbers', 'Plumber', 'Plumber', 'plumbing', 'plumber', 3),
 ('electricians', 'Electricians', 'Electrician', 'Electrician', 'hardware', 'electrician', 4),
 ('building-contractors', 'Civil & Building Contractors', 'Building Contractor', 'GeneralContractor', 'cement', 'contractor', 5),
 ('ac-repair', 'AC Repair & Service', 'AC Repair Technician', 'HVACBusiness', 'hardware', 'ac_repair', 6),
 ('ro-repair', 'RO Repair & Service', 'RO Repair Technician', 'HomeAndConstructionBusiness', 'plumbing', 'ro_repair', 7),
 ('waterproofing-contractors', 'Waterproofing Contractors', 'Waterproofing Contractor', 'HomeAndConstructionBusiness', 'paints', 'waterproofing', 8),
 ('fabricators-welders', 'Aluminium & Glass Fabricators', 'Fabricator', 'HomeAndConstructionBusiness', 'glass', 'fabricator', 9),
 ('pest-control', 'Pest Control & Anti-Termite', 'Pest Control Provider', 'HomeAndConstructionBusiness', 'plywood', 'pest_control', 10);

CREATE TABLE pros (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug              VARCHAR(90) NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),  -- never changes: it is the page link
  user_id           BIGINT UNIQUE REFERENCES users(id),     -- set = the person's own Mere Points account
  name              TEXT NOT NULL,
  city_slug         VARCHAR(40) NOT NULL REFERENCES seo_cities(slug),
  trade_slug        VARCHAR(40) NOT NULL REFERENCES trades(slug),   -- main trade: decides the page link
  trades            VARCHAR(40)[] NOT NULL,                          -- up to 3, main included; kept apart from app work types
  area_ids          BIGINT[] NOT NULL DEFAULT '{}',
  phone             VARCHAR(15),                             -- private: never sent to the website
  experience_years  SMALLINT CHECK (experience_years BETWEEN 0 AND 70),
  about             TEXT,
  starting_rate     VARCHAR(60),
  tasks             JSONB NOT NULL DEFAULT '[]',             -- [{name, price}]
  photos            JSONB NOT NULL DEFAULT '[]',             -- [{url, w, h}]
  status            VARCHAR(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('draft', 'pending', 'approved', 'rejected', 'removed')),
  reject_reason     TEXT,
  pending_edit      JSONB,                                    -- changes by the person waiting for approval; the old page stays up
  verified_at       TIMESTAMPTZ,                              -- phone, identity and city checked; separate from approval and from payment
  plan              VARCHAR(4) NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'pro')),
  pro_until         DATE,                                     -- empty = no end date
  source            VARCHAR(5) NOT NULL DEFAULT 'admin' CHECK (source IN ('admin', 'csv', 'self')),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  approved_at       TIMESTAMPTZ,
  CHECK (cardinality(trades) BETWEEN 1 AND 3 AND trade_slug = ANY (trades))
);
CREATE INDEX pros_city ON pros (city_slug, status);
CREATE UNIQUE INDEX pros_phone ON pros (phone, city_slug) WHERE phone IS NOT NULL AND status <> 'removed';

-- A verified shop vouching for a person in the same city.
CREATE TABLE shop_endorsements (
  listing_id  BIGINT NOT NULL REFERENCES seo_listings(id) ON DELETE CASCADE,
  pro_id      BIGINT NOT NULL REFERENCES pros(id) ON DELETE CASCADE,
  added_by    VARCHAR(5) NOT NULL CHECK (added_by IN ('shop', 'admin')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (listing_id, pro_id)
);
CREATE INDEX shop_endorsements_pro ON shop_endorsements (pro_id);

-- Website forms: "reach this person", contact page, and "remove my profile". Deleted after 12 months.
CREATE TABLE pro_leads (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  pro_id      BIGINT REFERENCES pros(id) ON DELETE CASCADE,
  kind        VARCHAR(8) NOT NULL CHECK (kind IN ('lead', 'contact', 'removal')),
  name        TEXT NOT NULL,
  phone       VARCHAR(40) NOT NULL,
  message     TEXT,
  for_pro     BOOLEAN NOT NULL DEFAULT FALSE,   -- the person was on Pro when it came in: they see it
  status      VARCHAR(10) NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'closed')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX pro_leads_recent ON pro_leads (created_at DESC);
CREATE INDEX pro_leads_pro ON pro_leads (pro_id, created_at DESC);
CREATE INDEX pro_leads_phone ON pro_leads (phone, created_at);
