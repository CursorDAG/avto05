// Хеш пароля с параметрами PasswordService (src/modules/auth/password.service.ts) —
// для ручной правки seed/пользователей. Живёт в apps/api: argon2 — зависимость api.
// Запуск: node apps/api/scripts/hash-password.mjs '<пароль>'
import argon2 from 'argon2';

const password = process.argv[2];
if (!password) {
  console.error('Usage: node scripts/hash-password.mjs <password>');
  process.exit(1);
}

const hash = await argon2.hash(password, {
  type: argon2.argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
});
console.log(hash);
