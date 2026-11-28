import { fetchFromApi } from './api';
import { Investment, InvestmentSummary, AssetType } from '@expense-tracker/shared';

export interface CreateInvestmentInput {
  assetType: AssetType | string;
  platformName: string;
  planName: string;
  investedAmount: number;
  currentValue?: number;
  interestOrRate?: number;
  unitLabel?: string;
  investedDate: string;
  maturityDate?: string;
  notes?: string;
}

export interface UpdateInvestmentInput extends Partial<CreateInvestmentInput> {}

export const investmentService = {
  async getAll(query?: {
    assetType?: string;
    startDate?: string;
    endDate?: string;
    search?: string;
  }): Promise<Investment[]> {
    const params = new URLSearchParams();
    if (query?.assetType && query.assetType !== 'ALL') {
      params.append('assetType', query.assetType);
    }
    if (query?.startDate) params.append('startDate', query.startDate);
    if (query?.endDate) params.append('endDate', query.endDate);
    if (query?.search) params.append('search', query.search);

    const qs = params.toString() ? `?${params.toString()}` : '';
    return fetchFromApi<Investment[]>(`/investments${qs}`);
  },

  async getSummary(query?: { startDate?: string; endDate?: string }): Promise<InvestmentSummary> {
    const params = new URLSearchParams();
    if (query?.startDate) params.append('startDate', query.startDate);
    if (query?.endDate) params.append('endDate', query.endDate);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return fetchFromApi<InvestmentSummary>(`/investments/summary${qs}`);
  },

  async getById(id: string): Promise<Investment> {
    return fetchFromApi<Investment>(`/investments/${id}`);
  },

  async create(data: CreateInvestmentInput): Promise<Investment> {
    return fetchFromApi<Investment>('/investments', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async update(id: string, data: UpdateInvestmentInput): Promise<Investment> {
    return fetchFromApi<Investment>(`/investments/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async delete(id: string): Promise<{ success: boolean }> {
    return fetchFromApi<{ success: boolean }>(`/investments/${id}`, {
      method: 'DELETE',
    });
  },
};
