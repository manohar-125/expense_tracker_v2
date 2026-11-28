import { fetchFromApi } from './api';
import { Category, SubCategory } from '@expense-tracker/shared';
import { syncWidgetCategories } from '../widgets/widgetStorage';

export const categoryService = {
  async getAll(includeArchived = false): Promise<Category[]> {
    let url = '/categories';
    if (includeArchived) url += '?includeArchived=true';
    const cats = await fetchFromApi<Category[]>(url);
    syncWidgetCategories(cats).catch(() => {});
    return cats;
  },

  async createCategory(data: {
    name: string;
    icon?: string;
    color?: string;
    monthlyBudgetLimit?: number;
    sortOrder?: number;
  }): Promise<Category> {
    return fetchFromApi<Category>('/categories', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async updateCategory(
    id: string,
    data: {
      name?: string;
      icon?: string;
      color?: string;
      monthlyBudgetLimit?: number;
      isArchived?: boolean;
    },
  ): Promise<Category> {
    return fetchFromApi<Category>(`/categories/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async deleteCategory(id: string, reassignToId?: string): Promise<any> {
    let url = `/categories/${id}`;
    if (reassignToId) url += `?reassignToId=${reassignToId}`;
    return fetchFromApi(url, { method: 'DELETE' });
  },

  async createSubCategory(data: {
    categoryId: string;
    name: string;
    icon?: string;
    color?: string;
  }): Promise<SubCategory> {
    return fetchFromApi<SubCategory>('/categories/subcategories', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async deleteSubCategory(id: string, reassignToId?: string): Promise<any> {
    let url = `/categories/subcategories/${id}`;
    if (reassignToId) url += `?reassignToId=${reassignToId}`;
    return fetchFromApi(url, { method: 'DELETE' });
  },
};
