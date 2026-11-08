# Мониторинг Avto05: watchdog проверяет прод и шлёт алерты по SMTP.
# Отдельный лёгкий образ, чтобы не тянуть зависимости в api/worker.
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
RUN npm install --no-audit --no-fund nodemailer@6.9.16
COPY infra/monitoring/watchdog.mjs ./
CMD ["node", "watchdog.mjs"]