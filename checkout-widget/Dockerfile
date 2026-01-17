FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
EXPOSE 3001
# Using a simple server to serve the 'dist' folder
RUN npm install -g serve
CMD ["serve", "-s", "dist", "-l", "3001"]