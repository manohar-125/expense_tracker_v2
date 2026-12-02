import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { CategoriesService } from '../categories/categories.service';

@Injectable()
export class ExpensesService {
  constructor(
    private prisma: PrismaService,
    private categoriesService: CategoriesService,
  ) {}

  private roundCurrency(val: number): number {
    return Math.round((val + Number.EPSILON) * 100) / 100;
  }

  private formatLocalDate(d = new Date()): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  private formatLocalMonth(d = new Date()): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  private validateMonthParam(month?: string): string | undefined {
    if (!month) return undefined;
    const trimmed = month.trim();
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(trimmed)) {
      throw new BadRequestException('Invalid month format (expected YYYY-MM)');
    }
    return trimmed;
  }

  private validateDateString(dateStr?: string): string | undefined {
    if (dateStr === undefined) return undefined;
    const trimmed = String(dateStr).trim();
    if (!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(trimmed)) {
      throw new BadRequestException('Invalid expenseDate format (expected YYYY-MM-DD)');
    }
    return trimmed;
  }

  private escapeCsvCell(value: unknown): string {
    const str = String(value ?? '');
    const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
    return `"${safe.replace(/"/g, '""')}"`;
  }

  private async validateOwnership(
    userId: string,
    refs: { categoryId?: string; subCategoryId?: string | null; vendorId?: string | null },
  ) {
    if (refs.categoryId) {
      const cat = await this.prisma.category.findFirst({
        where: { id: refs.categoryId, userId, deletedAt: null },
        select: { id: true },
      });
      if (!cat) throw new BadRequestException('Invalid category');
    }
    if (refs.subCategoryId) {
      const sub = await this.prisma.subCategory.findFirst({
        where: { id: refs.subCategoryId, userId, deletedAt: null },
        select: { id: true, categoryId: true },
      });
      if (!sub || (refs.categoryId && sub.categoryId !== refs.categoryId)) {
        throw new BadRequestException('Invalid sub-category');
      }
    }
    if (refs.vendorId) {
      const vendor = await this.prisma.vendor.findFirst({
        where: { id: refs.vendorId, userId, deletedAt: null },
        select: { id: true },
      });
      if (!vendor) throw new BadRequestException('Invalid vendor');
    }
  }

  async findAll(
    userId: string,
    query?: {
      month?: string;
      categoryId?: string;
      subCategoryId?: string;
      vendorId?: string;
      paymentMethod?: string;
      search?: string;
    },
  ) {
    const where: any = { userId, deletedAt: null };
    const cleanMonth = this.validateMonthParam(query?.month);

    if (cleanMonth) where.expenseDate = { startsWith: cleanMonth };
    if (query?.categoryId) where.categoryId = query.categoryId;
    if (query?.subCategoryId) where.subCategoryId = query.subCategoryId;
    if (query?.vendorId) where.vendorId = query.vendorId;
    if (query?.paymentMethod) where.paymentMethod = query.paymentMethod;
    if (query?.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { description: { contains: term, mode: 'insensitive' } },
        { billNumber: { contains: term, mode: 'insensitive' } },
        { notes: { contains: term, mode: 'insensitive' } },
      ];
    }

    const expenses = await this.prisma.expense.findMany({
      where,
      orderBy: { expenseDate: 'desc' },
      include: {
        category: { select: { id: true, name: true, icon: true, color: true } },
        subCategory: { select: { id: true, name: true, icon: true, color: true } },
        vendor: { select: { id: true, name: true } },
      },
    });

    return expenses.map((exp) => ({
      ...exp,
      categoryName: exp.category?.name || 'Uncategorized',
      categoryIcon: exp.category?.icon || 'folder',
      categoryColor: exp.category?.color || '#6F4E37',
      subCategoryName: exp.subCategory?.name || 'General',
      vendorName: exp.vendor?.name || null,
    }));
  }

  async findOne(userId: string, id: string) {
    const expense = await this.prisma.expense.findFirst({
      where: { id, userId, deletedAt: null },
      include: {
        category: { select: { id: true, name: true, icon: true, color: true } },
        subCategory: { select: { id: true, name: true, icon: true, color: true } },
        vendor: { select: { id: true, name: true } },
      },
    });
    if (!expense) throw new NotFoundException('Expense not found');
    return {
      ...expense,
      categoryName: expense.category?.name || 'Uncategorized',
      categoryIcon: expense.category?.icon || 'folder',
      categoryColor: expense.category?.color || '#6F4E37',
      subCategoryName: expense.subCategory?.name || 'General',
      vendorName: expense.vendor?.name || null,
    };
  }

  async create(
    userId: string,
    data: {
      expenseDate: string;
      categoryId: string;
      subCategoryId?: string | null;
      amount: number;
      description?: string | null;
      vendorId?: string | null;
      paymentMethod: string;
      paymentStatus?: string;
      billNumber?: string | null;
      notes?: string | null;
    },
  ) {
    if (!data || !data.categoryId) {
      throw new BadRequestException('Category ID is required');
    }
    const cleanSubCategoryId = data.subCategoryId || undefined;
    const cleanVendorId = data.vendorId || null;
    const cleanDate = data.expenseDate
      ? this.validateDateString(data.expenseDate)!
      : this.formatLocalDate();

    await this.validateOwnership(userId, {
      categoryId: data.categoryId,
      subCategoryId: cleanSubCategoryId,
      vendorId: cleanVendorId,
    });

    const cleanAmount = this.roundCurrency(Number(data.amount));
    if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
      throw new BadRequestException('Amount must be positive');
    }

    let subCategoryId = cleanSubCategoryId;
    if (!subCategoryId) {
      const generalSub = await this.prisma.subCategory.findFirst({
        where: { userId, categoryId: data.categoryId, name: 'General', deletedAt: null },
      });
      if (generalSub) subCategoryId = generalSub.id;
    }

    return this.prisma.expense.create({
      data: {
        userId,
        expenseDate: cleanDate,
        categoryId: data.categoryId,
        subCategoryId: subCategoryId || null,
        amount: cleanAmount,
        description: data.description || null,
        vendorId: cleanVendorId,
        paymentMethod: data.paymentMethod || 'UPI / GPay / PhonePe',
        paymentStatus: data.paymentStatus || 'Paid',
        billNumber: data.billNumber || null,
        notes: data.notes || null,
      },
      include: {
        category: { select: { id: true, name: true, icon: true, color: true } },
        subCategory: { select: { id: true, name: true, icon: true } },
      },
    });
  }

  async update(
    userId: string,
    id: string,
    data: {
      expenseDate?: string;
      categoryId?: string;
      subCategoryId?: string | null;
      amount?: number;
      description?: string | null;
      vendorId?: string | null;
      paymentMethod?: string;
      paymentStatus?: string;
      billNumber?: string | null;
      notes?: string | null;
    },
  ) {
    if (!data) {
      throw new BadRequestException('Update payload is required');
    }
    const existing = await this.findOne(userId, id);
    const cleanSubCategoryId =
      data.subCategoryId === undefined ? undefined : data.subCategoryId || null;
    const cleanVendorId =
      data.vendorId === undefined ? undefined : data.vendorId || null;

    await this.validateOwnership(userId, {
      categoryId: data.categoryId || existing.categoryId,
      subCategoryId: cleanSubCategoryId,
      vendorId: cleanVendorId,
    });

    const updateData: Record<string, any> = {};
    if (data.expenseDate !== undefined) {
      updateData.expenseDate = this.validateDateString(data.expenseDate);
    }
    if (data.categoryId !== undefined) updateData.categoryId = data.categoryId;
    if (cleanSubCategoryId !== undefined) updateData.subCategoryId = cleanSubCategoryId;
    if (data.amount !== undefined) {
      const cleanAmount = this.roundCurrency(Number(data.amount));
      if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
        throw new BadRequestException('Amount must be positive');
      }
      updateData.amount = cleanAmount;
    }
    if (data.description !== undefined) updateData.description = data.description || null;
    if (cleanVendorId !== undefined) updateData.vendorId = cleanVendorId;
    if (data.paymentMethod !== undefined) updateData.paymentMethod = data.paymentMethod;
    if (data.paymentStatus !== undefined) updateData.paymentStatus = data.paymentStatus;
    if (data.billNumber !== undefined) updateData.billNumber = data.billNumber || null;
    if (data.notes !== undefined) updateData.notes = data.notes || null;

    return this.prisma.expense.update({
      where: { id },
      data: updateData,
      include: {
        category: { select: { id: true, name: true, icon: true, color: true } },
        subCategory: { select: { id: true, name: true, icon: true } },
      },
    });
  }

  async remove(userId: string, id: string) {
    await this.findOne(userId, id);
    return this.prisma.expense.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  async getSummary(userId: string, month?: string) {
    const selectedMonth = this.validateMonthParam(month) || this.formatLocalMonth();
    const [yearStr, monthStr] = selectedMonth.split('-');
    const y = parseInt(yearStr, 10);
    const m = parseInt(monthStr, 10);
    const startDate = new Date(y, m - 1, 1, 0, 0, 0, 0);
    const endDate = new Date(y, m, 0, 23, 59, 59, 999);

    const [expenses, categories, subCategories, monthlyBudgetRecord, savingsEntries] = await Promise.all([
      this.prisma.expense.findMany({
        where: { userId, deletedAt: null, expenseDate: { startsWith: selectedMonth } },
        orderBy: { expenseDate: 'asc' },
        include: {
          category: { select: { id: true, name: true, icon: true, color: true, monthlyBudgetLimit: true } },
          subCategory: { select: { id: true, name: true, icon: true } },
        },
      }),
      this.prisma.category.findMany({
        where: { userId, deletedAt: null, isArchived: false },
      }),
      this.prisma.subCategory.findMany({
        where: { userId, deletedAt: null, isArchived: false },
      }),
      this.prisma.monthlyBudget.findUnique({
        where: { userId_month: { userId, month: selectedMonth } },
      }),
      this.prisma.savedEntry.findMany({
        where: { userId, savedAt: { gte: startDate, lte: endDate } },
        orderBy: { savedAt: 'desc' },
        include: {
          category: { select: { id: true, name: true, icon: true, color: true } },
          subCategory: { select: { id: true, name: true } },
        },
      }),
    ]);

    const totalAmount = this.roundCurrency(expenses.reduce((sum, e) => sum + e.amount, 0));
    const count = expenses.length;

    const catMap = new Map(categories.map((c) => [c.id, c]));
    const subMap = new Map(subCategories.map((s) => [s.id, s]));

    const catBreakdownMap: Record<
      string,
      {
        id: string;
        name: string;
        icon: string;
        color: string;
        budgetLimit: number;
        amount: number;
        count: number;
        subCategories: Record<string, { id: string; name: string; amount: number; count: number }>;
      }
    > = {};

    for (const exp of expenses) {
      const cat = catMap.get(exp.categoryId);
      const catId = exp.categoryId;
      if (!catBreakdownMap[catId]) {
        catBreakdownMap[catId] = {
          id: catId,
          name: cat?.name || 'Other',
          icon: cat?.icon || 'folder',
          color: cat?.color || '#6F4E37',
          budgetLimit: cat?.monthlyBudgetLimit || 0,
          amount: 0,
          count: 0,
          subCategories: {},
        };
      }
      catBreakdownMap[catId].amount = this.roundCurrency(catBreakdownMap[catId].amount + exp.amount);
      catBreakdownMap[catId].count += 1;

      const subId = exp.subCategoryId || 'general';
      const subName = exp.subCategory?.name || subMap.get(subId)?.name || 'General';
      if (!catBreakdownMap[catId].subCategories[subId]) {
        catBreakdownMap[catId].subCategories[subId] = { id: subId, name: subName, amount: 0, count: 0 };
      }
      catBreakdownMap[catId].subCategories[subId].amount = this.roundCurrency(
        catBreakdownMap[catId].subCategories[subId].amount + exp.amount,
      );
      catBreakdownMap[catId].subCategories[subId].count += 1;
    }

    const categoryBreakdown = Object.values(catBreakdownMap)
      .map((item) => ({
        id: item.id,
        name: item.name,
        icon: item.icon,
        color: item.color,
        amount: item.amount,
        count: item.count,
        budgetLimit: item.budgetLimit,
        budgetPercent: item.budgetLimit > 0 ? Math.round((item.amount / item.budgetLimit) * 100) : null,
        percentage: totalAmount > 0 ? Math.round((item.amount / totalAmount) * 100) : 0,
        subCategories: Object.values(item.subCategories)
          .map((sub) => ({
            ...sub,
            percentage: item.amount > 0 ? Math.round((sub.amount / item.amount) * 100) : 0,
          }))
          .sort((a, b) => b.amount - a.amount),
      }))
      .sort((a, b) => b.amount - a.amount);

    const byPaymentMethod: Record<string, number> = {};
    const dailyMap: Record<string, number> = {};
    for (const exp of expenses) {
      byPaymentMethod[exp.paymentMethod] = this.roundCurrency((byPaymentMethod[exp.paymentMethod] || 0) + exp.amount);
      dailyMap[exp.expenseDate] = this.roundCurrency((dailyMap[exp.expenseDate] || 0) + exp.amount);
    }

    const dailyTrend = Object.entries(dailyMap).map(([date, amount]) => ({
      date,
      dayNum: parseInt(date.slice(8, 10), 10),
      amount,
    }));

    const monthlyBudget = monthlyBudgetRecord?.totalBudget ?? 50000;
    const budgetRemaining =
      monthlyBudget > 0 ? this.roundCurrency(Math.max(0, monthlyBudget - totalAmount)) : 0;
    const budgetSpentPercent =
      monthlyBudget > 0 ? Math.min(100, Math.round((totalAmount / monthlyBudget) * 100)) : 0;

    const now = new Date();
    const isCurrentMonth = now.getFullYear() === y && now.getMonth() + 1 === m;
    const totalDaysInMonth = new Date(y, m, 0).getDate();
    const currentDay = isCurrentMonth ? now.getDate() : totalDaysInMonth;
    const daysRemaining = isCurrentMonth ? Math.max(0, totalDaysInMonth - currentDay) : 0;

    const dailyAverage = currentDay > 0 ? this.roundCurrency(totalAmount / currentDay) : 0;
    const projectedMonthlySpend = this.roundCurrency(dailyAverage * totalDaysInMonth);
    const safeDailyPace = daysRemaining > 0 ? this.roundCurrency(budgetRemaining / daysRemaining) : 0;

    const topExpense = expenses.length > 0
      ? expenses.reduce((max, e) => (e.amount > max.amount ? e : max), expenses[0])
      : null;

    const totalSaved = this.roundCurrency(savingsEntries.reduce((sum, s) => sum + s.amount, 0));
    const savingsCount = savingsEntries.length;
    const totalConsidered = totalAmount + totalSaved;
    const savingsToSpendRatio = totalConsidered > 0 ? Math.round((totalSaved / totalConsidered) * 100) : 0;

    const saveDatesSet = new Set(
      savingsEntries.map((e) => {
        const d = new Date(e.savedAt);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      }),
    );
    let streakDays = 0;
    for (let i = 0; i < 30; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (saveDatesSet.has(dateStr)) {
        streakDays++;
      } else if (i === 0) {
        continue;
      } else {
        break;
      }
    }

    return {
      month: selectedMonth,
      totalAmount,
      count,
      monthlyBudget,
      budgetRemaining,
      budgetSpentPercent,
      dailyAverage,
      projectedMonthlySpend,
      safeDailyPace,
      daysRemaining,
      categoryBreakdown,
      byPaymentMethod,
      dailyTrend,
      topExpense: topExpense
        ? {
            id: topExpense.id,
            description: topExpense.description || topExpense.category?.name || 'Expense',
            amount: topExpense.amount,
            date: topExpense.expenseDate,
            categoryName: topExpense.category?.name,
            subCategoryName: topExpense.subCategory?.name,
          }
        : null,
      savings: {
        totalSaved,
        savingsCount,
        savingsToSpendRatio,
        streakDays: Math.max(streakDays, savingsCount > 0 ? 1 : 0),
        recent: savingsEntries.slice(0, 5),
      },
    };
  }

  async parseRawText(userId: string, text: string) {
    if (!text || !text.trim()) return null;

    await this.categoriesService.ensureUserHasCategories(userId);

    const cleanText = text.trim();
    let amount: number | null = null;
    let vendor: string | null = null;
    let paymentMethod = 'UPI / GPay / PhonePe';
    let billNumber: string | null = null;

    const amountMatch = cleanText.match(/(?:rs\.?|inr|₹|debited|spent|paid)\s*[:]?\s*([0-9]+(?:,[0-9]+)*(?:\.[0-9]+)?)/i);
    if (amountMatch?.[1]) {
      amount = parseFloat(amountMatch[1].replace(/,/g, ''));
    } else {
      const numMatch = cleanText.match(/(?:^|\s)([0-9]+(?:\.[0-9]{1,2})?)(?:\s|$)/);
      if (numMatch?.[1]) amount = parseFloat(numMatch[1]);
    }

    if (/cash/i.test(cleanText)) paymentMethod = 'Cash';
    else if (/credit\s*card/i.test(cleanText)) paymentMethod = 'Credit Card';
    else if (/debit\s*card/i.test(cleanText)) paymentMethod = 'Debit Card';
    else if (/net\s*banking/i.test(cleanText)) paymentMethod = 'Net Banking';

    const vendorMatch = cleanText.match(/(?:to|at|vendor|paid to|spent on)\s+([A-Za-z0-9\s&'-]+?)(?:\s+via|\s+on|\s+ref|\s+dated|\.|\,|$)/i);
    if (vendorMatch?.[1]) vendor = vendorMatch[1].trim();

    const refMatch = cleanText.match(/(?:ref|txn|rrn|upi ref|bill)[:\s]*([A-Za-z0-9]+)/i);
    if (refMatch?.[1]) billNumber = refMatch[1].trim();

    const categories = await this.prisma.category.findMany({
      where: { userId, deletedAt: null, isArchived: false },
      include: { subCategories: { where: { userId, deletedAt: null, isArchived: false } } },
    });

    const lower = cleanText.toLowerCase();
    let targetCatName = 'Food & Dining';
    let targetSubName = 'General';

    if (/swiggy|zomato/i.test(lower)) {
      targetCatName = 'Food & Dining';
      targetSubName = 'Swiggy / Zomato';
    } else if (/blinkit|zepto|grocer|instamart|bigbasket|kirana|dmart|nature's basket/i.test(lower)) {
      targetCatName = 'Food & Dining';
      targetSubName = 'Groceries & Quick-Commerce';
    } else if (/coffee|starbucks|chai|tea|cafe|blue tokai|snack|bakery/i.test(lower)) {
      targetCatName = 'Food & Dining';
      targetSubName = 'Coffee & Snacks';
    } else if (/team lunch|client lunch|client dinner|client meal/i.test(lower)) {
      targetCatName = 'Food & Dining';
      targetSubName = 'Team / Client Meals';
    } else if (/food|lunch|dinner|restaurant|pizza|burger|eat|meal|dine/i.test(lower)) {
      targetCatName = 'Food & Dining';
      targetSubName = 'Dining Out';
    } else if (/uber|ola|rapido|cab|auto|taxi/i.test(lower)) {
      targetCatName = 'Transport & Travel';
      targetSubName = 'Cab / Auto (Uber/Ola/Rapido)';
    } else if (/fuel|petrol|diesel|ev charg|iocl|hpcl|bpcl|shell/i.test(lower)) {
      targetCatName = 'Transport & Travel';
      targetSubName = 'Fuel (Petrol/Diesel/EV)';
    } else if (/irctc|train|rail/i.test(lower)) {
      targetCatName = 'Transport & Travel';
      targetSubName = 'Train & Rail (IRCTC)';
    } else if (/metro|bus|bmtc|dmrc/i.test(lower)) {
      targetCatName = 'Transport & Travel';
      targetSubName = 'Metro & Bus';
    } else if (/flight|indigo|air india|vistara|spicejet|akasa|airport/i.test(lower)) {
      targetCatName = 'Transport & Travel';
      targetSubName = 'Flights';
    } else if (/hotel|airbnb|oyo|stay|resort|makemytrip|goibibo/i.test(lower)) {
      targetCatName = 'Transport & Travel';
      targetSubName = 'Hotels & Stay';
    } else if (/fastag|toll|parking/i.test(lower)) {
      targetCatName = 'Transport & Travel';
      targetSubName = 'Tolls, Parking & FASTag';
    } else if (/electricity|power|bescom|tata power|adani/i.test(lower)) {
      targetCatName = 'Housing & Bills';
      targetSubName = 'Electricity';
    } else if (/lpg|indane|bharat gas|hp gas|piped gas|water bill/i.test(lower)) {
      targetCatName = 'Housing & Bills';
      targetSubName = 'Water & Gas (LPG/PNG)';
    } else if (/wifi|internet|airtel|jio|vi|recharge|broadband|mobile bill/i.test(lower)) {
      targetCatName = 'Housing & Bills';
      targetSubName = 'Wi-Fi & Mobile Recharge';
    } else if (/society|maintenance|mygate|nobroker/i.test(lower)) {
      targetCatName = 'Housing & Bills';
      targetSubName = 'Society Maintenance';
    } else if (/maid|cook|domestic help|urban company|plumber|electrician/i.test(lower)) {
      targetCatName = 'Housing & Bills';
      targetSubName = 'Maid / Cook & Home Help';
    } else if (/rent/i.test(lower)) {
      targetCatName = 'Housing & Bills';
      targetSubName = 'House Rent';
    } else if (/netflix|spotify|hotstar|prime|youtube premium|ott|subscription/i.test(lower)) {
      targetCatName = 'Entertainment & Subscriptions';
      targetSubName = 'OTT & App Subscriptions';
    } else if (/bookmyshow|pvr|inox|movie|cinema|concert|event/i.test(lower)) {
      targetCatName = 'Entertainment & Subscriptions';
      targetSubName = 'Movies & Events';
    } else if (/steam|playstation|xbox|gaming|game/i.test(lower)) {
      targetCatName = 'Entertainment & Subscriptions';
      targetSubName = 'Games & Hobbies';
    } else if (/salon|grooming|haircut|nykaa|skincare|cosmetic/i.test(lower)) {
      targetCatName = 'Shopping & Personal';
      targetSubName = 'Personal Care & Grooming';
    } else if (/amazon|flipkart|myntra|zara|h&m|clothing|fashion|ajio|footwear|shoes/i.test(lower)) {
      targetCatName = 'Shopping & Personal';
      targetSubName = 'Clothing & Footwear';
    } else if (/croma|reliance digital|electronics|apple|gadget|laptop|phone/i.test(lower)) {
      targetCatName = 'Shopping & Personal';
      targetSubName = 'Electronics & Gadgets';
    } else if (/aws|gcp|cloud|github|openai|figma|slack|notion|saas|software|domain/i.test(lower)) {
      targetCatName = 'Business & Ops';
      targetSubName = 'Software, SaaS & Cloud';
    } else if (/stationery|furniture|office suppl/i.test(lower)) {
      targetCatName = 'Business & Ops';
      targetSubName = 'Office Supplies & Equipment';
    } else if (/1mg|pharmeasy|pharmacy|meds|medicine|chemist/i.test(lower)) {
      targetCatName = 'Health & Wellness';
      targetSubName = 'Pharmacy & Medicines';
    } else if (/lab|diagnostic|thyrocare|lal path|blood test/i.test(lower)) {
      targetCatName = 'Health & Wellness';
      targetSubName = 'Lab Tests & Diagnostics';
    } else if (/doctor|hospital|apollo|clinic/i.test(lower)) {
      targetCatName = 'Health & Wellness';
      targetSubName = 'Doctor & Clinic';
    } else if (/gym|cult|fitness|workout|yoga|protein/i.test(lower)) {
      targetCatName = 'Health & Wellness';
      targetSubName = 'Fitness, Gym & Sports';
    } else if (/insurance|lic|policybazaar|acko|hdfc ergo/i.test(lower)) {
      targetCatName = 'Finance, Insurance & Taxes';
      targetSubName = 'Health / Life / Vehicle Insurance';
    } else if (/emi|loan/i.test(lower)) {
      targetCatName = 'Finance, Insurance & Taxes';
      targetSubName = 'EMIs & Loan Payments';
    } else if (/gst|income tax|tax|challan|ca fee/i.test(lower)) {
      targetCatName = 'Finance, Insurance & Taxes';
      targetSubName = 'Income Tax / GST / CA Fees';
    } else if (/udemy|coursera|course|tuition|exam/i.test(lower)) {
      targetCatName = 'Gifts, Education & Misc';
      targetSubName = 'Courses & Upskilling';
    } else if (/gift|donation|charity|temple/i.test(lower)) {
      targetCatName = 'Gifts, Education & Misc';
      targetSubName = 'Gifts & Celebrations';
    }

    let matchedCat = categories.find((c) => {
      const cName = c.name.toLowerCase();
      const tName = targetCatName.toLowerCase();
      return (
        cName === tName ||
        cName.includes(tName) ||
        tName.includes(cName) ||
        (tName.includes('food') && cName.includes('food')) ||
        (tName.includes('transport') && (cName.includes('transport') || cName.includes('travel'))) ||
        (tName.includes('housing') && (cName.includes('housing') || cName.includes('util') || cName.includes('bill'))) ||
        (tName.includes('shopping') && cName.includes('shop')) ||
        (tName.includes('health') && cName.includes('health')) ||
        (tName.includes('entertainment') && cName.includes('entertainment')) ||
        (tName.includes('business') && (cName.includes('business') || cName.includes('office'))) ||
        (tName.includes('finance') && (cName.includes('finance') || cName.includes('insurance') || cName.includes('tax'))) ||
        (tName.includes('gift') && (cName.includes('gift') || cName.includes('education') || cName.includes('misc')))
      );
    });
    if (!matchedCat && categories.length > 0) matchedCat = categories[0];

    let matchedSubId: string | undefined;
    let matchedSubName: string | undefined;
    if (matchedCat && matchedCat.subCategories.length > 0) {
      const sub = matchedCat.subCategories.find(
        (s) =>
          s.name.toLowerCase().includes(targetSubName.toLowerCase()) ||
          targetSubName.toLowerCase().includes(s.name.toLowerCase()),
      );
      const fallback = sub || matchedCat.subCategories.find((s) => s.name.toLowerCase() === 'general') || matchedCat.subCategories[0];
      matchedSubId = fallback.id;
      matchedSubName = fallback.name;
    }

    return {
      amount: amount || 0,
      description: vendor ? `Payment to ${vendor}` : cleanText.slice(0, 45),
      vendorName: vendor,
      categoryId: matchedCat ? matchedCat.id : undefined,
      categoryName: matchedCat ? matchedCat.name : targetCatName,
      subCategoryId: matchedSubId,
      subCategoryName: matchedSubName,
      paymentMethod,
      billNumber,
      notes: cleanText,
      expenseDate: this.formatLocalDate(),
    };
  }

  async exportCsv(userId: string, month?: string) {
    const expenses = await this.findAll(userId, { month });
    const headers = [
      'ID',
      'Date',
      'Category',
      'Sub-Category',
      'Vendor',
      'Amount (INR)',
      'Payment Method',
      'Payment Status',
      'Bill Number',
      'Description',
      'Notes',
    ];

    const rows = expenses.map((e) => [
      this.escapeCsvCell(e.id),
      this.escapeCsvCell(e.expenseDate),
      this.escapeCsvCell(e.categoryName),
      this.escapeCsvCell(e.subCategoryName || ''),
      this.escapeCsvCell(e.vendorName || ''),
      e.amount,
      this.escapeCsvCell(e.paymentMethod),
      this.escapeCsvCell(e.paymentStatus),
      this.escapeCsvCell(e.billNumber || ''),
      this.escapeCsvCell(e.description || ''),
      this.escapeCsvCell(e.notes || ''),
    ]);

    return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  }
}
