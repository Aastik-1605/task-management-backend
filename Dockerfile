FROM node:24-bookworm-slim

WORKDIR /app

# Copy dependency manifests and npm configuration
COPY package*.json ./
COPY .npmrc ./

RUN npm config get legacy-peer-deps
RUN npm config get install-links

# Install production dependencies
RUN npm ci --omit=dev

# Copy application source
COPY --chown=node:node . .

# Run application as non-root user
USER node

EXPOSE 5000

CMD ["npm", "start"]