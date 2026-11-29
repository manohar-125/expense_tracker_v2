require('dotenv/config');
const { PrismaClient } = require('@prisma/client');
const { randomUUID } = require('crypto');

const prisma = new PrismaClient();

async function main() {
  const targetEmail = process.env.TARGET_USER_EMAIL?.trim().toLowerCase();
  const targetUserIdEnv = process.env.TARGET_USER_ID?.trim();

  const users = await prisma.$queryRawUnsafe(
    `SELECT id, email FROM "User" ORDER BY "createdAt" ASC`,
  );

  if (users.length === 0) {
    throw new Error(
      'No users exist in "User". Register an account first or create a user before migrating existing data.',
    );
  }

  let targetUser = users[0];
  if (targetUserIdEnv) {
    const found = users.find((u) => u.id === targetUserIdEnv);
    if (!found) throw new Error(`TARGET_USER_ID ${targetUserIdEnv} not found`);
    targetUser = found;
  } else if (targetEmail) {
    const found = users.find((u) => u.email.toLowerCase() === targetEmail);
    if (!found) throw new Error(`TARGET_USER_EMAIL ${targetEmail} not found`);
    targetUser = found;
  } else if (users.length > 1) {
    console.log(
      `Multiple users found (${users.map((u) => u.email).join(', ')}). Defaulting to earliest user: ${targetUser.email}. Override with TARGET_USER_EMAIL=... if needed.`,
    );
  }

  console.log(`Migrating orphan rows to user: ${targetUser.email} (${targetUser.id})`);

  const tablesWithUserId = [
    'Category',
    'SubCategory',
    'Vendor',
    'Expense',
    'SavedEntry',
    'MonthlyBudget',
    'CategoryBudget',
    'Investment',
  ];

  for (const table of tablesWithUserId) {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "userId" TEXT`,
    );
    await prisma.$executeRawUnsafe(
      `UPDATE "${table}" SET "userId" = $1 WHERE "userId" IS NULL`,
      targetUser.id,
    );
  }

  await prisma.$executeRawUnsafe(
    `ALTER TABLE "CategoryBudget" ADD COLUMN IF NOT EXISTS "monthlyBudgetId" TEXT`,
  );
  await prisma.$executeRawUnsafe(
    `ALTER TABLE "CategoryBudget" DROP CONSTRAINT IF EXISTS "CategoryBudget_month_fkey"`,
  );
  await prisma.$executeRawUnsafe(`DROP INDEX IF EXISTS "MonthlyBudget_month_key"`);
  await prisma.$executeRawUnsafe(`DROP INDEX IF EXISTS "CategoryBudget_month_categoryId_key"`);

  const orphanBudgetMonths = await prisma.$queryRawUnsafe(
    `SELECT DISTINCT cb."userId", cb."month"
     FROM "CategoryBudget" cb
     LEFT JOIN "MonthlyBudget" mb ON mb."userId" = cb."userId" AND mb."month" = cb."month"
     WHERE mb."id" IS NULL`,
  );

  for (const row of orphanBudgetMonths) {
    await prisma.$executeRawUnsafe(
      `INSERT INTO "MonthlyBudget" ("id", "userId", "month", "totalBudget", "rolloverUnused", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, 50000, false, NOW(), NOW())`,
      randomUUID(),
      row.userId,
      row.month,
    );
  }

  await prisma.$executeRawUnsafe(
    `UPDATE "CategoryBudget" cb
     SET "monthlyBudgetId" = mb."id"
     FROM "MonthlyBudget" mb
     WHERE cb."monthlyBudgetId" IS NULL
       AND mb."userId" = cb."userId"
       AND mb."month" = cb."month"`,
  );

  console.log('Backfill complete. Next run: npx prisma db push && npx prisma generate');
}

main()
  .catch((err) => {
    console.error('Migration failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
