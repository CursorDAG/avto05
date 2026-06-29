FROM node:20-alpine
WORKDIR /app
COPY package.json server.js ./
EXPOSE 3030
USER node
CMD ["node", "server.js"]
