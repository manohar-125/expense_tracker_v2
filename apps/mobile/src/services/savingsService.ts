import { fetchFromApi } from './api';
import { SavedEntry } from '@expense-tracker/shared';

export interface SavingsStats {
  month: string;
  totalSaved: number;
  count: number;
  streakDays: number;
  topTemptations: Array<{ source: string; count: number; amount: number }>;
  recent: SavedEntry[];
}

export const savingsService = {
  async getAll(month?: string): Promise<SavedEntry[]> {
    let url = '/savings';
    if (month) url += `?month=${month}`;
    return fetchFromApi<SavedEntry[]>(url);
  },

  async getStats(month?: string): Promise<SavingsStats> {
    let url = '/savings/stats';
    if (month) url += `?month=${month}`;
    return fetchFromApi<SavingsStats>(url);
  },

  async create(data: {
    amount: number;
    title: string;
    temptationSource?: string;
    categoryId: string;
    subCategoryId?: string;
    savedAt?: string;
    notes?: string;
  }): Promise<SavedEntry> {
    return fetchFromApi<SavedEntry>('/savings', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async delete(id: string): Promise<{ success: boolean }> {
    return fetchFromApi<{ success: boolean }>(`/savings/${id}`, {
      method: 'DELETE',
    });
  },
};
