FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
EXPOSE 8000
# This starts the Express API
CMD ["node", "src/app.js"]