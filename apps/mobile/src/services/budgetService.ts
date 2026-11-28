import { fetchFromApi } from './api';
import { BudgetSummary } from '@expense-tracker/shared';

export const budgetService = {
  async getBudget(month?: string): Promise<BudgetSummary> {
    let url = '/budgets';
    if (month) url += `?month=${month}`;
    return fetchFromApi<BudgetSummary>(url);
  },

  async setBudget(data: {
    month: string;
    totalBudget: number;
    rolloverUnused?: boolean;
    categoryBudgets?: { categoryId: string; allocatedAmount: number }[];
  }): Promise<BudgetSummary> {
    return fetchFromApi<BudgetSummary>('/budgets', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
};
