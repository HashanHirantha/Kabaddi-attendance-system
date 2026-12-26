FROM node:22-alpine

WORKDIR /app

COPY package.json server.js formatter.js scheduler.js ./
RUN mkdir -p /app/data

ENV BOT_DATA_DIR=/app/data
ENV TZ=Asia/Colombo

EXPOSE 4000

CMD ["node", "server.js"]
