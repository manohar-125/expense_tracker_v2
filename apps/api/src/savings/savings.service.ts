import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

@Injectable()
export class SavingsService {
  constructor(private prisma: PrismaService) {}

  private async validateCategoryOwnership(
    userId: string,
    categoryId?: string,
    subCategoryId?: string | null,
  ) {
    if (categoryId) {
      const cat = await this.prisma.category.findFirst({
        where: { id: categoryId, userId, deletedAt: null },
        select: { id: true },
      });
      if (!cat) throw new BadRequestException('Invalid category');
    }
    if (subCategoryId) {
      const sub = await this.prisma.subCategory.findFirst({
        where: { id: subCategoryId, userId, deletedAt: null },
        select: { id: true, categoryId: true },
      });
      if (!sub || (categoryId && sub.categoryId !== categoryId)) {
        throw new BadRequestException('Invalid sub-category');
      }
    }
  }

  async create(
    userId: string,
    data: {
      amount: number;
      title: string;
      temptationSource?: string;
      categoryId: string;
      subCategoryId?: string;
      savedAt?: string;
      notes?: string;
    },
  ) {
    await this.validateCategoryOwnership(userId, data.categoryId, data.subCategoryId);
    const savedDate = data.savedAt ? new Date(data.savedAt) : new Date();

    return this.prisma.savedEntry.create({
      data: {
        userId,
        amount: Math.round(data.amount * 100) / 100,
        title: data.title,
        temptationSource: data.temptationSource || 'Impulse Resisted',
        categoryId: data.categoryId,
        subCategoryId: data.subCategoryId,
        savedAt: savedDate,
        notes: data.notes,
      },
      include: {
        category: { select: { id: true, name: true, icon: true, color: true } },
        subCategory: { select: { id: true, name: true } },
      },
    });
  }

  async findAll(userId: string, month?: string) {
    const where: any = { userId };

    if (month) {
      const [yearStr, monthStr] = month.split('-');
      const y = parseInt(yearStr, 10);
      const m = parseInt(monthStr, 10);
      const startDate = new Date(y, m - 1, 1, 0, 0, 0, 0);
      const endDate = new Date(y, m, 0, 23, 59, 59, 999);

      where.savedAt = {
        gte: startDate,
        lte: endDate,
      };
    }

    return this.prisma.savedEntry.findMany({
      where,
      orderBy: { savedAt: 'desc' },
      include: {
        category: { select: { id: true, name: true, icon: true, color: true } },
        subCategory: { select: { id: true, name: true } },
      },
    });
  }

  async findOne(userId: string, id: string) {
    const entry = await this.prisma.savedEntry.findFirst({
      where: { id, userId },
      include: {
        category: { select: { id: true, name: true, icon: true, color: true } },
        subCategory: { select: { id: true, name: true } },
      },
    });
    if (!entry) throw new NotFoundException('Saved entry not found');
    return entry;
  }

  async update(
    userId: string,
    id: string,
    data: {
      amount?: number;
      title?: string;
      temptationSource?: string;
      categoryId?: string;
      subCategoryId?: string | null;
      savedAt?: string;
      notes?: string | null;
    },
  ) {
    const existing = await this.findOne(userId, id);
    const cleanSubCategoryId =
      data.subCategoryId === undefined ? undefined : data.subCategoryId || null;

    await this.validateCategoryOwnership(
      userId,
      data.categoryId || existing.categoryId,
      cleanSubCategoryId,
    );

    const updateData: Record<string, any> = {};
    if (data.amount !== undefined) {
      const cleanAmount = Math.round(Number(data.amount) * 100) / 100;
      if (isNaN(cleanAmount) || cleanAmount <= 0) {
        throw new BadRequestException('Amount must be positive');
      }
      updateData.amount = cleanAmount;
    }
    if (data.title !== undefined) updateData.title = data.title;
    if (data.temptationSource !== undefined) updateData.temptationSource = data.temptationSource;
    if (data.categoryId !== undefined) updateData.categoryId = data.categoryId;
    if (cleanSubCategoryId !== undefined) updateData.subCategoryId = cleanSubCategoryId;
    if (data.savedAt) updateData.savedAt = new Date(data.savedAt);
    if (data.notes !== undefined) updateData.notes = data.notes || null;

    return this.prisma.savedEntry.update({
      where: { id },
      data: updateData,
      include: {
        category: { select: { id: true, name: true, icon: true, color: true } },
        subCategory: { select: { id: true, name: true } },
      },
    });
  }

  async remove(userId: string, id: string) {
    await this.findOne(userId, id);
    return this.prisma.savedEntry.delete({
      where: { id },
    });
  }

  async getStats(userId: string, month?: string) {
    const entries = await this.findAll(userId, month);
    const totalSaved = entries.reduce((sum, e) => sum + e.amount, 0);

    // Group by temptation source
    const bySourceMap: Record<string, { count: number; amount: number; source: string }> = {};
    for (const e of entries) {
      const src = e.temptationSource || 'Impulse Resisted';
      if (!bySourceMap[src]) {
        bySourceMap[src] = { source: src, count: 0, amount: 0 };
      }
      bySourceMap[src].count += 1;
      bySourceMap[src].amount += e.amount;
    }

    const topTemptations = Object.values(bySourceMap).sort((a, b) => b.amount - a.amount);

    // Calculate streak days (consecutive recent days with at least 1 save)
    const datesSet = new Set(
      entries.map((e) => {
        const d = new Date(e.savedAt);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      }),
    );

    let streak = 0;
    const now = new Date();
    // Check backwards from today
    for (let i = 0; i < 30; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (datesSet.has(dateStr)) {
        streak++;
      } else if (i === 0) {
        // Today hasn't had a save yet, check if yesterday had
        continue;
      } else {
        break;
      }
    }

    return {
      month: month || new Date().toISOString().slice(0, 7),
      totalSaved: Math.round(totalSaved * 100) / 100,
      count: entries.length,
      streakDays: Math.max(streak, entries.length > 0 ? 1 : 0),
      topTemptations,
      recent: entries.slice(0, 5),
    };
  }
}
