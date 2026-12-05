-- A contractor typed a city that is not set up yet. Super Admin adds the city, then the person becomes a pending profile.
CREATE TABLE city_requests (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  city_name   TEXT NOT NULL,
  name        TEXT NOT NULL,
  phone       VARCHAR(15) NOT NULL,
  trade_slug  VARCHAR(40) NOT NULL REFERENCES trades(slug),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX city_requests_once ON city_requests (lower(city_name), phone);
