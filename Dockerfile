FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npx vite build
ENV HOST=0.0.0.0 PORT=5173
EXPOSE 5173
CMD ["node", "server/index.mjs"]
