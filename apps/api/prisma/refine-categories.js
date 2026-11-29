require('dotenv/config');
const { PrismaClient } = require('@prisma/client');
const { refineCategoriesForUser } = require('../dist/categories/category-presets');

function buildUrl(rawUrl) {
  if (!rawUrl) return undefined;
  try {
    const u = new URL(rawUrl);
    if (!u.searchParams.has('connect_timeout')) u.searchParams.set('connect_timeout', '30');
    if (!u.searchParams.has('pool_timeout')) u.searchParams.set('pool_timeout', '30');
    return u.toString();
  } catch {
    return rawUrl;
  }
}

const dbUrl = buildUrl(process.env.DATABASE_URL);
const prisma = new PrismaClient(dbUrl ? { datasources: { db: { url: dbUrl } } } : undefined);

async function withRetry(fn, attempts = 4) {
  for (let i = 1; i <= attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      if (i === attempts) throw err;
      console.warn(`Attempt ${i}/${attempts} failed (${err.code || err.message}), retrying in 3s...`);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

async function main() {
  const users = await withRetry(() => prisma.user.findMany({ select: { id: true, email: true } }));
  if (users.length === 0) {
    console.log('No users found; nothing to refine.');
    return;
  }

  for (const user of users) {
    console.log(`Refining categories for user ${user.email} (${user.id})...`);
    await withRetry(() =>
      prisma.$transaction(async (tx) => {
        await refineCategoriesForUser(tx, user.id);
      }, { timeout: 60000 }),
    );
  }

  console.log('Category refinement complete!');
}

main()
  .catch((err) => {
    console.error('Refinement failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
