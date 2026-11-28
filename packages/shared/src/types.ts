export interface Category {
  id: string;
  name: string;
  icon?: string | null;
  color?: string | null;
  monthlyBudgetLimit?: number | null;
  isArchived?: boolean;
  sortOrder: number;
  subCategories?: SubCategory[];
  createdAt?: string | Date;
  updatedAt?: string | Date;
  deletedAt?: string | Date | null;
}

export interface SubCategory {
  id: string;
  categoryId: string;
  name: string;
  icon?: string | null;
  color?: string | null;
  isArchived?: boolean;
  sortOrder: number;
  createdAt?: string | Date;
  updatedAt?: string | Date;
  deletedAt?: string | Date | null;
}

export interface Vendor {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  createdAt?: string | Date;
  updatedAt?: string | Date;
  deletedAt?: string | Date | null;
}

export interface Expense {
  id: string;
  expenseDate: string;
  categoryId: string;
  subCategoryId?: string | null;
  amount: number;
  description?: string | null;
  vendorId?: string | null;
  paymentMethod: string;
  paymentStatus: string;
  billNumber?: string | null;
  notes?: string | null;
  categoryName?: string;
  categoryIcon?: string;
  categoryColor?: string;
  subCategoryName?: string;
  vendorName?: string | null;
  createdAt?: string | Date;
  updatedAt?: string | Date;
  deletedAt?: string | Date | null;
}

export interface SavedEntry {
  id: string;
  amount: number;
  title: string;
  temptationSource?: string | null;
  categoryId: string;
  subCategoryId?: string | null;
  savedAt: string | Date;
  notes?: string | null;
  createdAt?: string | Date;
  updatedAt?: string | Date;
  category?: {
    id: string;
    name: string;
    icon?: string | null;
    color?: string | null;
  };
  subCategory?: {
    id: string;
    name: string;
  } | null;
}

export interface CategoryBudget {
  id?: string;
  month: string;
  categoryId: string;
  allocatedAmount: number;
  spent?: number;
  remaining?: number;
  percentUsed?: number;
  isWarning?: boolean;
  isExceeded?: boolean;
  category?: {
    id: string;
    name: string;
    icon?: string | null;
    color?: string | null;
  };
}

export interface MonthlyBudget {
  id?: string;
  month: string;
  totalBudget: number;
  rolloverUnused?: boolean;
  categoryBudgets?: CategoryBudget[];
}

export interface BudgetSummary {
  month: string;
  totalBudget: number;
  rolloverUnused: boolean;
  inherited: boolean;
  totalSpent: number;
  totalRemaining: number;
  percentUsed: number;
  totalAllocated: number;
  unallocatedRemaining: number;
  categoryBudgets: CategoryBudget[];
}

export interface SubCategoryBreakdown {
  id: string;
  name: string;
  amount: number;
  count: number;
  percentage: number;
}

export interface CategoryBreakdown {
  id: string;
  name: string;
  icon: string;
  color: string;
  amount: number;
  count: number;
  budgetLimit?: number;
  budgetPercent?: number | null;
  percentage: number;
  subCategories: SubCategoryBreakdown[];
}

export interface ExpenseSummary {
  month: string;
  totalAmount: number;
  count: number;
  monthlyBudget: number;
  budgetRemaining: number;
  budgetSpentPercent: number;
  dailyAverage: number;
  projectedMonthlySpend: number;
  safeDailyPace: number;
  daysRemaining: number;
  categoryBreakdown: CategoryBreakdown[];
  byPaymentMethod: Record<string, number>;
  dailyTrend: Array<{ date: string; dayNum: number; amount: number }>;
  topExpense?: {
    id: string;
    description?: string;
    amount: number;
    date: string;
    categoryName?: string;
    subCategoryName?: string;
  } | null;
  savings: {
    totalSaved: number;
    savingsCount: number;
    savingsToSpendRatio: number;
    streakDays: number;
    recent: SavedEntry[];
  };
}

export type AssetType = 'GOLD' | 'STOCK' | 'BOND' | 'FD';

export interface Investment {
  id: string;
  userId?: string | null;
  assetType: AssetType | string;
  platformName: string;
  planName: string;
  investedAmount: number;
  currentValue?: number | null;
  interestOrRate?: number | null;
  unitLabel?: string | null;
  investedDate: string | Date;
  maturityDate?: string | Date | null;
  notes?: string | null;
  createdAt?: string | Date;
  updatedAt?: string | Date;
}

export interface AssetAllocationItem {
  assetType: AssetType | string;
  invested: number;
  currentValue: number;
  count: number;
  gainLoss: number;
  gainLossPercent: number;
  percentageOfPortfolio: number;
}

export interface InvestmentSummary {
  totalInvested: number;
  totalCurrentValue: number;
  totalGainLoss: number;
  totalGainLossPercent: number;
  assetBreakdown: AssetAllocationItem[];
}
