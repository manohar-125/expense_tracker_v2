import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

const DEFAULT_CATEGORY_PRESETS = [
  {
    name: 'Food & Dining',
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
  },
  {
    name: 'Housing & Bills',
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
  },
  {
    name: 'Transport & Travel',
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
  },
  {
    name: 'Shopping & Personal',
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
  },
  {
    name: 'Health & Wellness',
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
  },
  {
    name: 'Entertainment & Subscriptions',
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
  },
  {
    name: 'Business & Ops',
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
  },
  {
    name: 'Finance, Insurance & Taxes',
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
  },
  {
    name: 'Gifts, Education & Misc',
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
  },
];

@Injectable()
export class CategoriesService {
  constructor(private prisma: PrismaService) {}

  async seedDefaultsForUser(userId: string) {
    for (const cat of DEFAULT_CATEGORY_PRESETS) {
      let existingCat = await this.prisma.category.findFirst({
        where: { userId, name: cat.name, deletedAt: null },
      });

      if (!existingCat) {
        existingCat = await this.prisma.category.create({
          data: {
            userId,
            name: cat.name,
            icon: cat.icon,
            color: cat.color,
            monthlyBudgetLimit: cat.monthlyBudgetLimit,
            sortOrder: cat.sortOrder,
            isArchived: false,
          },
        });
      }

      let subOrder = 1;
      for (const sub of cat.subs) {
        const existingSub = await this.prisma.subCategory.findFirst({
          where: { userId, categoryId: existingCat.id, name: sub, deletedAt: null },
        });
        if (!existingSub) {
          await this.prisma.subCategory.create({
            data: {
              userId,
              categoryId: existingCat.id,
              name: sub,
              icon: cat.icon,
              sortOrder: subOrder++,
              isArchived: false,
            },
          });
        }
      }
    }

    const userCategories = await this.prisma.category.findMany({
      where: { userId, deletedAt: null },
    });
    for (const cat of userCategories) {
      const subs = await this.prisma.subCategory.findMany({
        where: { userId, categoryId: cat.id, deletedAt: null },
      });
      const hasGeneral = subs.some((s) => s.name.toLowerCase() === 'general');
      if (!hasGeneral) {
        await this.prisma.subCategory.create({
          data: {
            userId,
            categoryId: cat.id,
            name: 'General',
            icon: cat.icon || 'pricetag',
            sortOrder: 99,
            isArchived: false,
          },
        });
      }
    }
  }

  async ensureUserHasCategories(userId: string) {
    const count = await this.prisma.category.count({
      where: { userId, deletedAt: null },
    });
    if (count === 0) {
      await this.seedDefaultsForUser(userId);
    }
  }

  async findAll(userId: string, includeArchived = false) {
    await this.ensureUserHasCategories(userId);

    const whereCat: any = { userId, deletedAt: null };
    if (!includeArchived) {
      whereCat.isArchived = false;
    }

    const categories = await this.prisma.category.findMany({
      where: whereCat,
      orderBy: { sortOrder: 'asc' },
    });

    const whereSub: any = { userId, deletedAt: null };
    if (!includeArchived) {
      whereSub.isArchived = false;
    }

    const subCategories = await this.prisma.subCategory.findMany({
      where: whereSub,
      orderBy: { sortOrder: 'asc' },
    });

    return categories.map((cat) => ({
      ...cat,
      subCategories: subCategories.filter((sub) => sub.categoryId === cat.id),
    }));
  }

  async findOne(userId: string, id: string) {
    const category = await this.prisma.category.findFirst({
      where: { id, userId, deletedAt: null },
      include: {
        subCategories: {
          where: { userId, deletedAt: null },
          orderBy: { sortOrder: 'asc' },
        },
      },
    });
    if (!category) throw new NotFoundException('Category not found');
    return category;
  }

  async createCategory(
    userId: string,
    data: {
      name: string;
      icon?: string;
      color?: string;
      monthlyBudgetLimit?: number;
      sortOrder?: number;
    },
  ) {
    if (!data.name?.trim()) {
      throw new BadRequestException('Category name is required');
    }
    const cat = await this.prisma.category.create({
      data: {
        userId,
        name: data.name.trim(),
        icon: data.icon || 'folder',
        color: data.color || '#6F4E37',
        monthlyBudgetLimit: data.monthlyBudgetLimit,
        sortOrder: data.sortOrder || 0,
        isArchived: false,
      },
    });

    // Auto-create "General" fallback sub-category so user is never blocked
    await this.prisma.subCategory.create({
      data: {
        userId,
        categoryId: cat.id,
        name: 'General',
        icon: data.icon || 'pricetag',
        sortOrder: 99,
        isArchived: false,
      },
    });

    return this.findOne(userId, cat.id);
  }

  async updateCategory(
    userId: string,
    id: string,
    data: {
      name?: string;
      icon?: string;
      color?: string;
      monthlyBudgetLimit?: number;
      isArchived?: boolean;
      sortOrder?: number;
    },
  ) {
    await this.findOne(userId, id);
    const updateData: Record<string, any> = {};
    if (data.name !== undefined) updateData.name = data.name.trim();
    if (data.icon !== undefined) updateData.icon = data.icon;
    if (data.color !== undefined) updateData.color = data.color;
    if (data.monthlyBudgetLimit !== undefined) updateData.monthlyBudgetLimit = data.monthlyBudgetLimit;
    if (data.isArchived !== undefined) updateData.isArchived = data.isArchived;
    if (data.sortOrder !== undefined) updateData.sortOrder = data.sortOrder;

    return this.prisma.category.update({
      where: { id },
      data: updateData,
    });
  }

  async deleteCategory(userId: string, id: string, reassignToId?: string) {
    await this.findOne(userId, id);
    const expenseCount = await this.prisma.expense.count({
      where: { userId, categoryId: id, deletedAt: null },
    });

    const savingsCount = await this.prisma.savedEntry.count({
      where: { userId, categoryId: id },
    });

    if (expenseCount > 0 || savingsCount > 0) {
      if (reassignToId) {
        await this.findOne(userId, reassignToId);
        // Reassign expenses and savings to target category owned by same user
        await this.prisma.expense.updateMany({
          where: { userId, categoryId: id, deletedAt: null },
          data: { categoryId: reassignToId, subCategoryId: null },
        });
        await this.prisma.savedEntry.updateMany({
          where: { userId, categoryId: id },
          data: { categoryId: reassignToId, subCategoryId: null },
        });
      } else {
        // Soft delete / archive instead of orphaning
        return this.prisma.category.update({
          where: { id },
          data: { isArchived: true },
        });
      }
    }

    // Safe to soft-delete
    return this.prisma.category.update({
      where: { id },
      data: { deletedAt: new Date(), isArchived: true },
    });
  }

  // --- SubCategories ---
  async createSubCategory(
    userId: string,
    data: {
      categoryId: string;
      name: string;
      icon?: string;
      color?: string;
      sortOrder?: number;
    },
  ) {
    if (!data.name?.trim() || !data.categoryId) {
      throw new BadRequestException('Category ID and sub-category name are required');
    }
    await this.findOne(userId, data.categoryId);
    return this.prisma.subCategory.create({
      data: {
        userId,
        categoryId: data.categoryId,
        name: data.name.trim(),
        icon: data.icon || 'pricetag',
        color: data.color,
        sortOrder: data.sortOrder || 0,
        isArchived: false,
      },
    });
  }

  async updateSubCategory(
    userId: string,
    id: string,
    data: {
      name?: string;
      icon?: string;
      color?: string;
      isArchived?: boolean;
      sortOrder?: number;
    },
  ) {
    const existing = await this.prisma.subCategory.findFirst({ where: { id, userId, deletedAt: null } });
    if (!existing) throw new NotFoundException('Sub-category not found');
    const updateData: Record<string, any> = {};
    if (data.name !== undefined) updateData.name = data.name.trim();
    if (data.icon !== undefined) updateData.icon = data.icon;
    if (data.color !== undefined) updateData.color = data.color;
    if (data.isArchived !== undefined) updateData.isArchived = data.isArchived;
    if (data.sortOrder !== undefined) updateData.sortOrder = data.sortOrder;

    return this.prisma.subCategory.update({
      where: { id },
      data: updateData,
    });
  }

  async deleteSubCategory(userId: string, id: string, reassignToId?: string) {
    const existing = await this.prisma.subCategory.findFirst({ where: { id, userId, deletedAt: null } });
    if (!existing) throw new NotFoundException('Sub-category not found');
    const expenseCount = await this.prisma.expense.count({
      where: { userId, subCategoryId: id, deletedAt: null },
    });

    if (expenseCount > 0) {
      if (reassignToId) {
        const target = await this.prisma.subCategory.findFirst({
          where: { id: reassignToId, userId, deletedAt: null },
        });
        if (!target) throw new NotFoundException('Target sub-category not found');
        await this.prisma.expense.updateMany({
          where: { userId, subCategoryId: id, deletedAt: null },
          data: { subCategoryId: reassignToId },
        });
      } else {
        return this.prisma.subCategory.update({
          where: { id },
          data: { isArchived: true },
        });
      }
    }

    return this.prisma.subCategory.update({
      where: { id },
      data: { deletedAt: new Date(), isArchived: true },
    });
  }
}
