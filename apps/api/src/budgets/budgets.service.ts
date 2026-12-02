import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

@Injectable()
export class BudgetsService {
  constructor(private prisma: PrismaService) {}

  private getPreviousMonth(month: string): string {
    const [y, m] = month.split('-').map(Number);
    const date = new Date(y, m - 2, 1);
    const prevY = date.getFullYear();
    const prevM = String(date.getMonth() + 1).padStart(2, '0');
    return `${prevY}-${prevM}`;
  }

  async getBudget(userId: string, month?: string) {
    const trimmed = month?.trim();
    const now = new Date();
    const fallbackMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const selectedMonth =
      trimmed && /^\d{4}-\d{2}$/.test(trimmed)
        ? trimmed
        : fallbackMonth;

    // 1. Check if budget already exists for this month
    let budget = await this.prisma.monthlyBudget.findUnique({
      where: { userId_month: { userId, month: selectedMonth } },
      include: {
        categoryBudgets: {
          include: {
            category: {
              select: { id: true, name: true, icon: true, color: true },
            },
          },
        },
      },
    });

    let inherited = false;

    // 2. If not, try to inherit from previous month
    if (!budget) {
      const prevMonth = this.getPreviousMonth(selectedMonth);
      const prevBudget = await this.prisma.monthlyBudget.findUnique({
        where: { userId_month: { userId, month: prevMonth } },
        include: {
          categoryBudgets: {
            include: {
              category: {
                select: { id: true, name: true, icon: true, color: true },
              },
            },
          },
        },
      });

      if (prevBudget) {
        budget = {
          id: '',
          userId,
          month: selectedMonth,
          totalBudget: prevBudget.totalBudget,
          rolloverUnused: prevBudget.rolloverUnused,
          categoryBudgets: prevBudget.categoryBudgets.map((cb) => ({
            ...cb,
            month: selectedMonth,
          })),
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        inherited = true;
      }
    }

    // 3. If still not found, fall back to default budget and category limits
    if (!budget) {
      const defaultTotal = 50000;

      // Get user's category default limits
      const categories = await this.prisma.category.findMany({
        where: { userId, deletedAt: null, isArchived: false },
      });

      const initialCatBudgets = categories
        .filter((c) => c.monthlyBudgetLimit && c.monthlyBudgetLimit > 0)
        .map((c) => ({
          id: '',
          userId,
          monthlyBudgetId: '',
          month: selectedMonth,
          categoryId: c.id,
          allocatedAmount: c.monthlyBudgetLimit || 0,
          category: { id: c.id, name: c.name, icon: c.icon, color: c.color },
          createdAt: new Date(),
          updatedAt: new Date(),
        }));

      budget = {
        id: '',
        userId,
        month: selectedMonth,
        totalBudget: defaultTotal,
        rolloverUnused: false,
        categoryBudgets: initialCatBudgets,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      inherited = true;
    }

    // Calculate actual expenses for this month to provide real-time budget utilization
    const expenses = await this.prisma.expense.findMany({
      where: {
        userId,
        deletedAt: null,
        expenseDate: { startsWith: selectedMonth },
      },
    });

    const totalSpent = expenses.reduce((sum, e) => sum + e.amount, 0);
    const categorySpentMap: Record<string, number> = {};
    for (const exp of expenses) {
      categorySpentMap[exp.categoryId] = (categorySpentMap[exp.categoryId] || 0) + exp.amount;
    }

    const categoryBudgetsWithUsage = budget.categoryBudgets.map((cb) => {
      const spent = categorySpentMap[cb.categoryId] || 0;
      const remaining = Math.max(0, cb.allocatedAmount - spent);
      const percentUsed = cb.allocatedAmount > 0 ? Math.round((spent / cb.allocatedAmount) * 100) : 0;
      return {
        ...cb,
        spent,
        remaining,
        percentUsed,
        isWarning: percentUsed >= 80 && percentUsed < 100,
        isExceeded: percentUsed >= 100,
      };
    });

    const totalAllocated = budget.categoryBudgets.reduce((sum, cb) => sum + cb.allocatedAmount, 0);
    const unallocatedRemaining = Math.max(0, budget.totalBudget - totalAllocated);

    return {
      month: selectedMonth,
      totalBudget: budget.totalBudget,
      rolloverUnused: budget.rolloverUnused,
      inherited,
      totalSpent: Math.round(totalSpent * 100) / 100,
      totalRemaining: Math.round(Math.max(0, budget.totalBudget - totalSpent) * 100) / 100,
      percentUsed: budget.totalBudget > 0 ? Math.round((totalSpent / budget.totalBudget) * 100) : 0,
      totalAllocated,
      unallocatedRemaining,
      categoryBudgets: categoryBudgetsWithUsage,
    };
  }

  async upsertBudget(
    userId: string,
    data: {
      month: string;
      totalBudget: number;
      rolloverUnused?: boolean;
      categoryBudgets?: { categoryId: string; allocatedAmount: number }[];
    },
  ) {
    if (!data) {
      throw new BadRequestException('Budget payload is required');
    }
    const { month, totalBudget, rolloverUnused = false, categoryBudgets = [] } = data;
    const now = new Date();
    const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const cleanMonth = (month || defaultMonth).trim();
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(cleanMonth)) {
      throw new BadRequestException('Invalid month format (expected YYYY-MM)');
    }
    const cleanTotalBudget = Number(totalBudget);
    if (!Number.isFinite(cleanTotalBudget) || cleanTotalBudget < 0) {
      throw new BadRequestException('Total budget must be a non-negative number');
    }

    const positiveAllocations = (Array.isArray(categoryBudgets) ? categoryBudgets : [])
      .map((cb) => ({
        categoryId: cb.categoryId,
        allocatedAmount: Number(cb.allocatedAmount),
      }))
      .filter((cb) => Number.isFinite(cb.allocatedAmount) && cb.allocatedAmount > 0);

    if (positiveAllocations.length > 0) {
      const categoryIds = positiveAllocations.map((cb) => cb.categoryId);
      const ownedCategories = await this.prisma.category.findMany({
        where: { userId, id: { in: categoryIds }, deletedAt: null },
        select: { id: true },
      });
      if (ownedCategories.length !== new Set(categoryIds).size) {
        throw new BadRequestException('One or more categories do not belong to the user');
      }
    }

    // Atomic transaction so partial failure never deletes existing category allocations
    await this.prisma.$transaction(async (tx) => {
      const savedBudget = await tx.monthlyBudget.upsert({
        where: { userId_month: { userId, month: cleanMonth } },
        update: { totalBudget: cleanTotalBudget, rolloverUnused },
        create: { userId, month: cleanMonth, totalBudget: cleanTotalBudget, rolloverUnused },
      });

      await tx.categoryBudget.deleteMany({
        where: { userId, month: cleanMonth },
      });

      if (positiveAllocations.length > 0) {
        await tx.categoryBudget.createMany({
          data: positiveAllocations.map((cb) => ({
            userId,
            monthlyBudgetId: savedBudget.id,
            month: cleanMonth,
            categoryId: cb.categoryId,
            allocatedAmount: cb.allocatedAmount,
          })),
        });
      }
    });

    return this.getBudget(userId, cleanMonth);
  }
}
