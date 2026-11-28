import { Injectable, OnModuleInit, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

@Injectable()
export class CategoriesService implements OnModuleInit {
  constructor(private prisma: PrismaService) {}

  async onModuleInit() {
    await this.seedDefaultsIfNeeded();
  }

  async seedDefaultsIfNeeded() {
    const presets = [
      {
        name: 'Food & Dining',
        icon: 'restaurant',
        color: '#f59e0b',
        monthlyBudgetLimit: 12000,
        sortOrder: 1,
        subs: ['Swiggy / Zomato', 'Groceries & Blinkit', 'Coffee & Snacks', 'Dining Out', 'General'],
      },
      {
        name: 'Transport',
        icon: 'car-sport',
        color: '#06b6d4',
        monthlyBudgetLimit: 6000,
        sortOrder: 2,
        subs: ['Fuel (Petrol/Diesel)', 'Cab / Auto (Uber/Ola)', 'Metro & Bus', 'Flights', 'General'],
      },
      {
        name: 'Bills & Utilities',
        icon: 'flash',
        color: '#eab308',
        monthlyBudgetLimit: 8000,
        sortOrder: 3,
        subs: ['Electricity', 'Wi-Fi & Mobile Recharge', 'House Rent', 'Subscriptions (OTT/Apps)', 'General'],
      },
      {
        name: 'Shopping',
        icon: 'cart',
        color: '#ec4899',
        monthlyBudgetLimit: 8000,
        sortOrder: 4,
        subs: ['Clothing & Fashion', 'Electronics & Gadgets', 'Home & Kitchen', 'Personal Care', 'General'],
      },
      {
        name: 'Business & Ops',
        icon: 'briefcase',
        color: '#3b82f6',
        monthlyBudgetLimit: 15000,
        sortOrder: 5,
        subs: ['Software & SaaS', 'Client Meetings', 'Business Travel', 'Office Supplies', 'General'],
      },
      {
        name: 'Health & Fitness',
        icon: 'heart',
        color: '#8b5cf6',
        monthlyBudgetLimit: 5000,
        sortOrder: 6,
        subs: ['Doctor & Pharmacy', 'Fitness & Gym', 'Salon & Grooming', 'General'],
      },
    ];

    for (const cat of presets) {
      let existingCat = await this.prisma.category.findFirst({
        where: { name: cat.name, deletedAt: null },
      });

      if (!existingCat) {
        existingCat = await this.prisma.category.create({
          data: {
            name: cat.name,
            icon: cat.icon,
            color: cat.color,
            monthlyBudgetLimit: cat.monthlyBudgetLimit,
            sortOrder: cat.sortOrder,
            isArchived: false,
          },
        });
      } else {
        await this.prisma.category.update({
          where: { id: existingCat.id },
          data: {
            icon: existingCat.icon || cat.icon,
            color: existingCat.color || cat.color,
            monthlyBudgetLimit: existingCat.monthlyBudgetLimit || cat.monthlyBudgetLimit,
          },
        });
      }

      let subOrder = 1;
      for (const sub of cat.subs) {
        const existingSub = await this.prisma.subCategory.findFirst({
          where: { categoryId: existingCat.id, name: sub, deletedAt: null },
        });
        if (!existingSub) {
          await this.prisma.subCategory.create({
            data: {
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

    // Ensure all categories have a "General" fallback
    const allCategories = await this.prisma.category.findMany({ where: { deletedAt: null } });
    for (const cat of allCategories) {
      const subs = await this.prisma.subCategory.findMany({
        where: { categoryId: cat.id, deletedAt: null },
      });
      const hasGeneral = subs.some((s) => s.name.toLowerCase() === 'general');
      if (!hasGeneral) {
        await this.prisma.subCategory.create({
          data: {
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

  async findAll(includeArchived = false) {
    const whereCat: any = { deletedAt: null };
    if (!includeArchived) {
      whereCat.isArchived = false;
    }

    const categories = await this.prisma.category.findMany({
      where: whereCat,
      orderBy: { sortOrder: 'asc' },
    });

    const whereSub: any = { deletedAt: null };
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

  async findOne(id: string) {
    const category = await this.prisma.category.findUnique({
      where: { id },
      include: {
        subCategories: {
          where: { deletedAt: null },
          orderBy: { sortOrder: 'asc' },
        },
      },
    });
    if (!category || category.deletedAt) throw new NotFoundException('Category not found');
    return category;
  }

  async createCategory(data: {
    name: string;
    icon?: string;
    color?: string;
    monthlyBudgetLimit?: number;
    sortOrder?: number;
  }) {
    if (!data.name?.trim()) {
      throw new BadRequestException('Category name is required');
    }
    const cat = await this.prisma.category.create({
      data: {
        name: data.name.trim(),
        icon: data.icon || 'folder',
        color: data.color || '#6366f1',
        monthlyBudgetLimit: data.monthlyBudgetLimit,
        sortOrder: data.sortOrder || 0,
        isArchived: false,
      },
    });

    // Auto-create "General" fallback sub-category so user is never blocked
    await this.prisma.subCategory.create({
      data: {
        categoryId: cat.id,
        name: 'General',
        icon: data.icon || 'pricetag',
        sortOrder: 99,
        isArchived: false,
      },
    });

    return this.findOne(cat.id);
  }

  async updateCategory(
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
    await this.findOne(id);
    return this.prisma.category.update({
      where: { id },
      data,
    });
  }

  async deleteCategory(id: string, reassignToId?: string) {
    await this.findOne(id);
    const expenseCount = await this.prisma.expense.count({
      where: { categoryId: id, deletedAt: null },
    });

    const savingsCount = await this.prisma.savedEntry.count({
      where: { categoryId: id },
    });

    if (expenseCount > 0 || savingsCount > 0) {
      if (reassignToId) {
        // Reassign expenses and savings to target category
        await this.prisma.expense.updateMany({
          where: { categoryId: id, deletedAt: null },
          data: { categoryId: reassignToId, subCategoryId: null },
        });
        await this.prisma.savedEntry.updateMany({
          where: { categoryId: id },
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
  async createSubCategory(data: {
    categoryId: string;
    name: string;
    icon?: string;
    color?: string;
    sortOrder?: number;
  }) {
    if (!data.name?.trim() || !data.categoryId) {
      throw new BadRequestException('Category ID and sub-category name are required');
    }
    await this.findOne(data.categoryId);
    return this.prisma.subCategory.create({
      data: {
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
    id: string,
    data: {
      name?: string;
      icon?: string;
      color?: string;
      isArchived?: boolean;
      sortOrder?: number;
    },
  ) {
    const existing = await this.prisma.subCategory.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new NotFoundException('Sub-category not found');
    return this.prisma.subCategory.update({
      where: { id },
      data,
    });
  }

  async deleteSubCategory(id: string, reassignToId?: string) {
    const existing = await this.prisma.subCategory.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new NotFoundException('Sub-category not found');
    const expenseCount = await this.prisma.expense.count({
      where: { subCategoryId: id, deletedAt: null },
    });

    if (expenseCount > 0) {
      if (reassignToId) {
        await this.prisma.expense.updateMany({
          where: { subCategoryId: id, deletedAt: null },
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
