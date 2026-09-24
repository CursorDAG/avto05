import * as argon2 from 'argon2';

const ARGON2_OPTIONS: argon2.Options = {
  type: argon2.argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
};

async function main() {
  const password = process.argv[2] || 'password123';
  const hash = await argon2.hash(password, ARGON2_OPTIONS);
  console.log(hash);
}

main().catch(console.error);
