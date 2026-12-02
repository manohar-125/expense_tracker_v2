import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import {
  CANONICAL_CATEGORIES,
  LEGACY_CATEGORY_ALIASES,
  refineCategoriesForUser,
} from './category-presets';

@Injectable()
export class CategoriesService {
  private readonly inFlightRefinements = new Map<string, Promise<void>>();

  constructor(private prisma: PrismaService) {}

  async seedDefaultsForUser(userId: string) {
    for (const cat of CANONICAL_CATEGORIES) {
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
              sortOrder: sub === 'General' ? 99 : subOrder++,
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
      return;
    }

    // Automatically upgrade/deduplicate legacy preset categories once per user
    const legacyCount = await this.prisma.category.count({
      where: {
        userId,
        deletedAt: null,
        name: { in: LEGACY_CATEGORY_ALIASES },
      },
    });
    if (legacyCount > 0) {
      const existingJob = this.inFlightRefinements.get(userId);
      if (existingJob) {
        await existingJob;
        return;
      }
      const job = this.prisma
        .$transaction(async (tx) => {
          await refineCategoriesForUser(tx, userId);
        }, { timeout: 60000 })
        .finally(() => {
          this.inFlightRefinements.delete(userId);
        });
      this.inFlightRefinements.set(userId, job);
      await job;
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
    if (!data?.name?.trim()) {
      throw new BadRequestException('Category name is required');
    }
    const cleanName = data.name.trim();
    const duplicate = await this.prisma.category.findFirst({
      where: { userId, name: { equals: cleanName, mode: 'insensitive' }, deletedAt: null },
    });
    if (duplicate) {
      throw new BadRequestException(`Category "${cleanName}" already exists`);
    }
    if (
      data.monthlyBudgetLimit !== undefined &&
      data.monthlyBudgetLimit !== null &&
      (!Number.isFinite(Number(data.monthlyBudgetLimit)) || Number(data.monthlyBudgetLimit) < 0)
    ) {
      throw new BadRequestException('Category budget limit must be non-negative');
    }
    const cat = await this.prisma.category.create({
      data: {
        userId,
        name: cleanName,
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
    if (data.name !== undefined) {
      const cleanName = data.name.trim();
      if (!cleanName) throw new BadRequestException('Category name cannot be empty');
      const duplicate = await this.prisma.category.findFirst({
        where: {
          userId,
          id: { not: id },
          name: { equals: cleanName, mode: 'insensitive' },
          deletedAt: null,
        },
      });
      if (duplicate) throw new BadRequestException(`Category "${cleanName}" already exists`);
      updateData.name = cleanName;
    }
    if (data.icon !== undefined) updateData.icon = data.icon;
    if (data.color !== undefined) updateData.color = data.color;
    if (data.monthlyBudgetLimit !== undefined) {
      if (
        data.monthlyBudgetLimit !== null &&
        (!Number.isFinite(Number(data.monthlyBudgetLimit)) || Number(data.monthlyBudgetLimit) < 0)
      ) {
        throw new BadRequestException('Category budget limit must be non-negative');
      }
      updateData.monthlyBudgetLimit = data.monthlyBudgetLimit;
    }
    if (data.isArchived !== undefined) updateData.isArchived = data.isArchived;
    if (data.sortOrder !== undefined) updateData.sortOrder = data.sortOrder;

    return this.prisma.category.update({
      where: { id },
      data: updateData,
    });
  }

  async deleteCategory(userId: string, id: string, reassignToId?: string) {
    await this.findOne(userId, id);
    if (reassignToId && reassignToId === id) {
      throw new BadRequestException('Cannot reassign category to itself');
    }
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
    if (!data?.name?.trim() || !data?.categoryId) {
      throw new BadRequestException('Category ID and sub-category name are required');
    }
    await this.findOne(userId, data.categoryId);
    const cleanName = data.name.trim();
    const duplicate = await this.prisma.subCategory.findFirst({
      where: {
        userId,
        categoryId: data.categoryId,
        name: { equals: cleanName, mode: 'insensitive' },
        deletedAt: null,
      },
    });
    if (duplicate) {
      throw new BadRequestException(`Sub-category "${cleanName}" already exists`);
    }
    return this.prisma.subCategory.create({
      data: {
        userId,
        categoryId: data.categoryId,
        name: cleanName,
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
    if (data.name !== undefined) {
      const cleanName = data.name.trim();
      if (!cleanName) throw new BadRequestException('Sub-category name cannot be empty');
      const duplicate = await this.prisma.subCategory.findFirst({
        where: {
          userId,
          categoryId: existing.categoryId,
          id: { not: id },
          name: { equals: cleanName, mode: 'insensitive' },
          deletedAt: null,
        },
      });
      if (duplicate) throw new BadRequestException(`Sub-category "${cleanName}" already exists`);
      updateData.name = cleanName;
    }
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
