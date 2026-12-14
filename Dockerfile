# ⚠️ Dockerfile v1 — volontairement NON sécurisé
FROM node:18

WORKDIR /app

COPY . .

RUN npm install

EXPOSE 3000

CMD ["npm", "start"]
