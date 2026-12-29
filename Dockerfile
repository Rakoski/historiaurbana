FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm test && npm run build
# Packed once here, so that the server does not pack the maps for every visitor.
RUN find dist -type f \( -name '*.bin' -o -name '*.json' -o -name '*.js' -o -name '*.css' -o -name '*.html' \) -exec gzip -9 -k {} +

FROM nginx:stable-alpine AS runner
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html
EXPOSE 80
