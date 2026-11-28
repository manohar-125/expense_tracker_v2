import { Injectable } from '@nestjs/common';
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

  async getBudget(month?: string) {
    const selectedMonth = month || new Date().toISOString().slice(0, 7);

    // 1. Check if budget already exists for this month
    let budget = await this.prisma.monthlyBudget.findUnique({
      where: { month: selectedMonth },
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
        where: { month: prevMonth },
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

      // Get category default limits
      const categories = await this.prisma.category.findMany({
        where: { deletedAt: null, isArchived: false },
      });

      const initialCatBudgets = categories
        .filter((c) => c.monthlyBudgetLimit && c.monthlyBudgetLimit > 0)
        .map((c) => ({
          id: '',
          month: selectedMonth,
          categoryId: c.id,
          allocatedAmount: c.monthlyBudgetLimit || 0,
          category: { id: c.id, name: c.name, icon: c.icon, color: c.color },
          createdAt: new Date(),
          updatedAt: new Date(),
        }));

      budget = {
        id: '',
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

  async upsertBudget(data: {
    month: string;
    totalBudget: number;
    rolloverUnused?: boolean;
    categoryBudgets?: { categoryId: string; allocatedAmount: number }[];
  }) {
    const { month, totalBudget, rolloverUnused = false, categoryBudgets = [] } = data;

    // 1. Upsert MonthlyBudget
    await this.prisma.monthlyBudget.upsert({
      where: { month },
      update: { totalBudget, rolloverUnused },
      create: { month, totalBudget, rolloverUnused },
    });

    // 2. Update CategoryBudgets
    // Delete existing for this month
    await this.prisma.categoryBudget.deleteMany({
      where: { month },
    });

    // Insert new category budgets
    if (categoryBudgets.length > 0) {
      for (const cb of categoryBudgets) {
        if (cb.allocatedAmount > 0) {
          await this.prisma.categoryBudget.create({
            data: {
              month,
              categoryId: cb.categoryId,
              allocatedAmount: cb.allocatedAmount,
            },
          });
        }
      }
    }

    return this.getBudget(month);
  }
}
