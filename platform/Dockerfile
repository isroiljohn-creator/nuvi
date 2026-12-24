FROM node:22-alpine
RUN apk add --no-cache ffmpeg
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY server server
COPY public public
ENV NODE_ENV=production UPLOAD_DIR=/data/uploads
EXPOSE 3000
CMD ["node", "server/index.js"]
