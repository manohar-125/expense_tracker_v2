require('dotenv/config');
const { PrismaClient } = require('@prisma/client');
const { refineCategoriesForUser } = require('../dist/categories/category-presets');

const prisma = new PrismaClient();

async function main() {
  const users = await prisma.user.findMany({ select: { id: true, email: true } });
  if (users.length === 0) {
    console.log('No users found; nothing to refine.');
    return;
  }

  for (const user of users) {
    console.log(`Refining categories for user ${user.email} (${user.id})...`);
    await prisma.$transaction(async (tx) => {
      await refineCategoriesForUser(tx, user.id);
    }, { timeout: 60000 });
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
