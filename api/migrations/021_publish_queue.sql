-- "Publish website" only records a request; deploy/publish-web.sh on the server does the build.
ALTER TABLE seo_publishes ADD COLUMN state TEXT NOT NULL DEFAULT 'done' CHECK (state IN ('requested', 'building', 'done'));
ALTER TABLE seo_publishes ADD COLUMN started_at TIMESTAMPTZ;
