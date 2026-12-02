import { Alert, Platform } from 'react-native';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { fetchFromApi } from '../../services/api';
import {
  Expense,
  ExpenseSummary,
} from '@expense-tracker/shared';

export type ExpenseItem = Expense;

interface ParsedExpense {
  amount: number;
  description: string;
  vendorName?: string | null;
  categoryId: string;
  categoryName?: string;
  subCategoryId?: string;
  subCategoryName?: string;
  paymentMethod: string;
  billNumber?: string | null;
  notes: string;
  expenseDate: string;
}

export const expenseService = {
  async getAll(options?: {
    month?: string;
    categoryId?: string;
    subCategoryId?: string;
    paymentMethod?: string;
    search?: string;
  }): Promise<ExpenseItem[]> {
    let url = '/expenses';
    const params = new URLSearchParams();
    if (options?.month) params.append('month', options.month);
    if (options?.categoryId) params.append('categoryId', options.categoryId);
    if (options?.subCategoryId) params.append('subCategoryId', options.subCategoryId);
    if (options?.paymentMethod) params.append('paymentMethod', options.paymentMethod);
    if (options?.search) params.append('search', options.search);
    if (params.toString()) url += `?${params.toString()}`;
    return fetchFromApi<ExpenseItem[]>(url);
  },

  async getById(id: string): Promise<ExpenseItem> {
    return fetchFromApi<ExpenseItem>(`/expenses/${id}`);
  },

  async create(data: Partial<ExpenseItem>): Promise<ExpenseItem> {
    return fetchFromApi<ExpenseItem>('/expenses', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async update(id: string, data: Partial<ExpenseItem>): Promise<ExpenseItem> {
    return fetchFromApi<ExpenseItem>(`/expenses/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async delete(id: string): Promise<ExpenseItem> {
    return fetchFromApi<ExpenseItem>(`/expenses/${id}`, {
      method: 'DELETE',
    });
  },

  async getSummary(month?: string): Promise<ExpenseSummary> {
    let url = '/expenses/summary';
    if (month) url += `?month=${month}`;
    return fetchFromApi<ExpenseSummary>(url);
  },

  async parseText(text: string): Promise<ParsedExpense> {
    return fetchFromApi<ParsedExpense>('/expenses/parse-text', {
      method: 'POST',
      body: JSON.stringify({ text }),
    });
  },

  async exportCsv(month?: string): Promise<{ csv: string; filename: string }> {
    let url = '/expenses/export/csv';
    if (month) url += `?month=${month}`;
    return fetchFromApi<{ csv: string; filename: string }>(url);
  },

  async shareCsv(month?: string): Promise<void> {
    const { csv, filename } = await this.exportCsv(month);
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && typeof document !== 'undefined') {
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const blobUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = blobUrl;
        link.setAttribute('download', filename);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(blobUrl);
        return;
      }
      throw new Error('CSV download unavailable in this browser context');
    }

    const file = new File(Paths.document, filename);
    file.write(csv);

    const isAvailable = await Sharing.isAvailableAsync();
    if (isAvailable) {
      await Sharing.shareAsync(file.uri, {
        mimeType: 'text/csv',
        dialogTitle: `Export Expenses${month ? ` - ${month}` : ''}`,
        UTI: 'public.comma-separated-values-text',
      });
    } else {
      Alert.alert('File Saved', `Saved to ${file.uri}`);
    }
  },
};
