# Use a lightweight Node.js image
FROM node:18-alpine

# Create app directory
WORKDIR /app

# 1. Install dependencies first (better caching)
COPY package.json package-lock.json ./
# --only=production skips devDependencies like 'nodemon'
RUN npm ci --only=production

# 2. Copy the rest of your app source code
COPY server.js ./

# Cloud Run injects the PORT env variable (default 8080)
EXPOSE 8080

# Start the server
CMD [ "node", "server.js" ]