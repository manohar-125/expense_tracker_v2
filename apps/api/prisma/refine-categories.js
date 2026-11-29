require('dotenv/config');
const { PrismaClient } = require('@prisma/client');
const { randomUUID } = require('crypto');

const prisma = new PrismaClient();

const CANONICAL_CATEGORIES = [
  {
    name: 'Food & Dining',
    aliases: ['Food & Meals'],
    icon: 'restaurant',
    color: '#f59e0b',
    monthlyBudgetLimit: 12000,
    sortOrder: 1,
    subs: [
      'Groceries & Quick-Commerce',
      'Swiggy / Zomato',
      'Dining Out',
      'Coffee & Snacks',
      'Team / Client Meals',
      'General',
    ],
    subAliases: {
      'Groceries & Blinkit': 'Groceries & Quick-Commerce',
      'Team Lunch': 'Team / Client Meals',
      'Client Entertainment': 'Team / Client Meals',
    },
  },
  {
    name: 'Housing & Bills',
    aliases: ['Bills & Utilities', 'Utilities'],
    icon: 'home',
    color: '#eab308',
    monthlyBudgetLimit: 15000,
    sortOrder: 2,
    subs: [
      'House Rent',
      'Society Maintenance',
      'Electricity',
      'Water & Gas (LPG/PNG)',
      'Wi-Fi & Mobile Recharge',
      'Maid / Cook & Home Help',
      'Home Repairs',
      'General',
    ],
    subAliases: {
      Internet: 'Wi-Fi & Mobile Recharge',
      Telephone: 'Wi-Fi & Mobile Recharge',
    },
  },
  {
    name: 'Transport & Travel',
    aliases: ['Transport', 'Travel & Transport'],
    icon: 'car-sport',
    color: '#06b6d4',
    monthlyBudgetLimit: 6000,
    sortOrder: 3,
    subs: [
      'Fuel (Petrol/Diesel/EV)',
      'Cab / Auto (Uber/Ola/Rapido)',
      'Metro & Bus',
      'Train & Rail (IRCTC)',
      'Flights',
      'Hotels & Stay',
      'Tolls, Parking & FASTag',
      'Vehicle Maintenance',
      'General',
    ],
    subAliases: {
      Fuel: 'Fuel (Petrol/Diesel/EV)',
      'Fuel (Petrol/Diesel)': 'Fuel (Petrol/Diesel/EV)',
      'Cab / Auto (Uber/Ola)': 'Cab / Auto (Uber/Ola/Rapido)',
      'Taxi / Cab': 'Cab / Auto (Uber/Ola/Rapido)',
      Hotel: 'Hotels & Stay',
    },
  },
  {
    name: 'Shopping & Personal',
    aliases: ['Shopping'],
    icon: 'cart',
    color: '#ec4899',
    monthlyBudgetLimit: 8000,
    sortOrder: 4,
    subs: [
      'Clothing & Footwear',
      'Electronics & Gadgets',
      'Home & Kitchen',
      'Personal Care & Grooming',
      'Books & Stationery',
      'General',
    ],
    subAliases: {
      'Clothing & Fashion': 'Clothing & Footwear',
      'Personal Care': 'Personal Care & Grooming',
    },
  },
  {
    name: 'Health & Wellness',
    aliases: ['Health & Fitness'],
    icon: 'heart',
    color: '#8b5cf6',
    monthlyBudgetLimit: 5000,
    sortOrder: 5,
    subs: [
      'Doctor & Clinic',
      'Pharmacy & Medicines',
      'Lab Tests & Diagnostics',
      'Fitness, Gym & Sports',
      'General',
    ],
    subAliases: {
      'Doctor & Pharmacy': 'Doctor & Clinic',
      'Fitness & Gym': 'Fitness, Gym & Sports',
    },
  },
  {
    name: 'Entertainment & Subscriptions',
    aliases: [],
    icon: 'film',
    color: '#a855f7',
    monthlyBudgetLimit: 4000,
    sortOrder: 6,
    subs: [
      'OTT & App Subscriptions',
      'Movies & Events',
      'Games & Hobbies',
      'Weekend Outings',
      'General',
    ],
    subAliases: {},
  },
  {
    name: 'Business & Ops',
    aliases: ['Office Supplies', 'Software & Subscriptions'],
    icon: 'briefcase',
    color: '#3b82f6',
    monthlyBudgetLimit: 15000,
    sortOrder: 7,
    subs: [
      'Software, SaaS & Cloud',
      'Office Supplies & Equipment',
      'Client Meetings',
      'Business Travel',
      'Marketing & Ads',
      'Legal & Accounting',
      'General',
    ],
    subAliases: {
      'Software & SaaS': 'Software, SaaS & Cloud',
      'Cloud Hosting': 'Software, SaaS & Cloud',
      'SaaS Tools': 'Software, SaaS & Cloud',
      'Office Supplies': 'Office Supplies & Equipment',
      Stationery: 'Office Supplies & Equipment',
      Furniture: 'Office Supplies & Equipment',
      Equipment: 'Office Supplies & Equipment',
    },
  },
  {
    name: 'Finance, Insurance & Taxes',
    aliases: [],
    icon: 'shield-checkmark',
    color: '#10b981',
    monthlyBudgetLimit: 10000,
    sortOrder: 8,
    subs: [
      'Health / Life / Vehicle Insurance',
      'EMIs & Loan Payments',
      'Income Tax / GST / CA Fees',
      'Bank & Card Charges',
      'General',
    ],
    subAliases: {},
  },
  {
    name: 'Gifts, Education & Misc',
    aliases: [],
    icon: 'gift',
    color: '#6366f1',
    monthlyBudgetLimit: 4000,
    sortOrder: 9,
    subs: [
      'Courses & Upskilling',
      'Gifts & Celebrations',
      'Donations & Charity',
      'Family Support',
      'Miscellaneous',
      'General',
    ],
    subAliases: {},
  },
];

// Cross-category subcategory moves (when a sub moved to another canonical parent)
const CROSS_CATEGORY_SUB_MOVES = [
  {
    fromSubName: 'Subscriptions (OTT/Apps)',
    toCatName: 'Entertainment & Subscriptions',
    toSubName: 'OTT & App Subscriptions',
  },
  {
    fromSubName: 'Salon & Grooming',
    toCatName: 'Shopping & Personal',
    toSubName: 'Personal Care & Grooming',
  },
];

async function refineForUser(tx, userId) {
  const canonicalMap = new Map(); // canonicalName -> category row

  const userCats = await tx.category.findMany({
    where: { userId, deletedAt: null },
  });

  // 1. Ensure each canonical category exists (reusing canonical name or first alias)
  for (const spec of CANONICAL_CATEGORIES) {
    let primary = userCats.find((c) => c.name === spec.name);
    if (!primary) {
      primary = userCats.find((c) => spec.aliases.includes(c.name));
    }

    if (primary) {
      primary = await tx.category.update({
        where: { id: primary.id },
        data: {
          name: spec.name,
          icon: spec.icon,
          color: spec.color,
          monthlyBudgetLimit: primary.monthlyBudgetLimit || spec.monthlyBudgetLimit,
          sortOrder: spec.sortOrder,
          isArchived: false,
        },
      });
    } else {
      primary = await tx.category.create({
        data: {
          id: randomUUID(),
          userId,
          name: spec.name,
          icon: spec.icon,
          color: spec.color,
          monthlyBudgetLimit: spec.monthlyBudgetLimit,
          sortOrder: spec.sortOrder,
          isArchived: false,
        },
      });
    }
    canonicalMap.set(spec.name, { cat: primary, spec });
  }

  // 2. Ensure all canonical subcategories exist on each canonical category
  const canonicalSubMap = new Map(); // `${catId}::${subName}` -> sub row
  for (const [catName, { cat, spec }] of canonicalMap.entries()) {
    const existingSubs = await tx.subCategory.findMany({
      where: { userId, categoryId: cat.id, deletedAt: null },
    });

    for (let i = 0; i < spec.subs.length; i++) {
      const subName = spec.subs[i];
      const sortOrder = subName === 'General' ? 99 : i + 1;
      let sub = existingSubs.find((s) => s.name === subName);
      if (!sub) {
        // Check if an alias exists directly on this canonical category
        const aliasEntry = Object.entries(spec.subAliases).find(([, target]) => target === subName);
        if (aliasEntry) {
          sub = existingSubs.find((s) => s.name === aliasEntry[0]);
        }
      }

      if (sub) {
        sub = await tx.subCategory.update({
          where: { id: sub.id },
          data: {
            name: subName,
            icon: spec.icon,
            sortOrder,
            isArchived: false,
          },
        });
      } else {
        sub = await tx.subCategory.create({
          data: {
            id: randomUUID(),
            userId,
            categoryId: cat.id,
            name: subName,
            icon: spec.icon,
            sortOrder,
            isArchived: false,
          },
        });
      }
      canonicalSubMap.set(`${cat.id}::${subName}`, sub);
    }
  }

  // 3. Handle cross-category subcategory moves before merging within categories
  for (const move of CROSS_CATEGORY_SUB_MOVES) {
    const targetEntry = canonicalMap.get(move.toCatName);
    if (!targetEntry) continue;
    const targetSub = canonicalSubMap.get(`${targetEntry.cat.id}::${move.toSubName}`);
    if (!targetSub) continue;

    const oldSubs = await tx.subCategory.findMany({
      where: { userId, name: move.fromSubName, id: { not: targetSub.id } },
    });
    for (const oldSub of oldSubs) {
      await tx.expense.updateMany({
        where: { userId, subCategoryId: oldSub.id },
        data: { categoryId: targetEntry.cat.id, subCategoryId: targetSub.id },
      });
      await tx.savedEntry.updateMany({
        where: { userId, subCategoryId: oldSub.id },
        data: { categoryId: targetEntry.cat.id, subCategoryId: targetSub.id },
      });
      await tx.subCategory.delete({ where: { id: oldSub.id } });
    }
  }

  // 4. Merge alias categories and duplicate subcategories into canonical ones
  const refreshedCats = await tx.category.findMany({ where: { userId, deletedAt: null } });
  for (const [catName, { cat: targetCat, spec }] of canonicalMap.entries()) {
    const duplicateCats = refreshedCats.filter(
      (c) => c.id !== targetCat.id && (c.name === spec.name || spec.aliases.includes(c.name)),
    );

    const sourcesToClean = [targetCat, ...duplicateCats];
    const generalSub = canonicalSubMap.get(`${targetCat.id}::General`);

    for (const srcCat of sourcesToClean) {
      const srcSubs = await tx.subCategory.findMany({
        where: { userId, categoryId: srcCat.id },
      });

      for (const srcSub of srcSubs) {
        const mappedSubName = spec.subAliases[srcSub.name] || (spec.subs.includes(srcSub.name) ? srcSub.name : null);
        const targetSub = mappedSubName
          ? canonicalSubMap.get(`${targetCat.id}::${mappedSubName}`)
          : generalSub;

        if (targetSub && srcSub.id !== targetSub.id) {
          await tx.expense.updateMany({
            where: { userId, subCategoryId: srcSub.id },
            data: { categoryId: targetCat.id, subCategoryId: targetSub.id },
          });
          await tx.savedEntry.updateMany({
            where: { userId, subCategoryId: srcSub.id },
            data: { categoryId: targetCat.id, subCategoryId: targetSub.id },
          });
          // Delete old non-canonical sub if it isn't one of the canonical target subs
          if (![...canonicalSubMap.values()].some((cs) => cs.id === srcSub.id)) {
            await tx.subCategory.delete({ where: { id: srcSub.id } });
          }
        }
      }

      if (srcCat.id !== targetCat.id) {
        await tx.expense.updateMany({
          where: { userId, categoryId: srcCat.id },
          data: { categoryId: targetCat.id },
        });
        await tx.savedEntry.updateMany({
          where: { userId, categoryId: srcCat.id },
          data: { categoryId: targetCat.id },
        });

        // Merge CategoryBudget rows cleanly without violating unique (userId, month, categoryId)
        const srcBudgets = await tx.categoryBudget.findMany({
          where: { userId, categoryId: srcCat.id },
        });
        for (const sb of srcBudgets) {
          const existingTargetBudget = await tx.categoryBudget.findFirst({
            where: { userId, month: sb.month, categoryId: targetCat.id },
          });
          if (existingTargetBudget) {
            await tx.categoryBudget.update({
              where: { id: existingTargetBudget.id },
              data: { allocatedAmount: existingTargetBudget.allocatedAmount + sb.allocatedAmount },
            });
            await tx.categoryBudget.delete({ where: { id: sb.id } });
          } else {
            await tx.categoryBudget.update({
              where: { id: sb.id },
              data: { categoryId: targetCat.id },
            });
          }
        }

        await tx.category.delete({ where: { id: srcCat.id } });
      }
    }
  }
}

async function main() {
  const users = await prisma.user.findMany({ select: { id: true, email: true } });
  if (users.length === 0) {
    console.log('No users found; nothing to refine.');
    return;
  }

  for (const user of users) {
    console.log(`Refining categories for user ${user.email} (${user.id})...`);
    await prisma.$transaction(async (tx) => {
      await refineForUser(tx, user.id);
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
