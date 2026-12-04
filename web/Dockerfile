# Static build served by nginx (for local docker-compose; on AWS the same files go to S3 + CloudFront).
FROM node:22-alpine AS build
WORKDIR /app
ARG NEXT_PUBLIC_API_URL=/v1
ARG NEXT_PUBLIC_GOOGLE_CLIENT_ID=""
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL NEXT_PUBLIC_GOOGLE_CLIENT_ID=$NEXT_PUBLIC_GOOGLE_CLIENT_ID NEXT_TELEMETRY_DISABLED=1
# Where the build reads the public shop pages from (the relative /v1 above cannot be fetched at build time).
ARG SEO_API_URL=""
ENV SEO_API_URL=$SEO_API_URL
COPY package*.json ./
RUN npm ci
COPY . .
# Pass a new value to rebuild the pages from fresh shop data without reinstalling packages.
ARG SEO_CACHE_BUST=""
RUN npm run build

FROM nginx:1.27-alpine
COPY --from=build /app/out /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
