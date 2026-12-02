import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

export interface CreateInvestmentDto {
  assetType: string;
  platformName: string;
  planName: string;
  investedAmount: number;
  currentValue?: number;
  interestOrRate?: number;
  unitLabel?: string;
  investedDate: string | Date;
  maturityDate?: string | Date;
  notes?: string;
}

export interface UpdateInvestmentDto {
  assetType?: string;
  platformName?: string;
  planName?: string;
  investedAmount?: number;
  currentValue?: number;
  interestOrRate?: number;
  unitLabel?: string;
  investedDate?: string | Date;
  maturityDate?: string | Date;
  notes?: string;
}

@Injectable()
export class InvestmentsService {
  constructor(private prisma: PrismaService) {}

  private parseValidDate(val: string | Date, fieldName: string): Date {
    const d = new Date(val);
    if (!val || isNaN(d.getTime())) {
      throw new BadRequestException(`Invalid ${fieldName}`);
    }
    return d;
  }

  async create(userId: string, dto: CreateInvestmentDto) {
    if (!dto) {
      throw new BadRequestException('Investment payload is required');
    }
    if (!dto.planName?.trim()) {
      throw new BadRequestException('Plan name is required');
    }
    const investedAmount = Number(dto.investedAmount);
    if (!Number.isFinite(investedAmount) || investedAmount <= 0) {
      throw new BadRequestException('Invested amount must be positive');
    }
    const currentValue =
      dto.currentValue !== undefined && dto.currentValue !== null
        ? Number(dto.currentValue)
        : investedAmount;
    if (!Number.isFinite(currentValue) || currentValue < 0) {
      throw new BadRequestException('Current value must be non-negative');
    }
    let interestOrRate: number | null = null;
    if (dto.interestOrRate !== undefined && dto.interestOrRate !== null && String(dto.interestOrRate) !== '') {
      const rate = Number(dto.interestOrRate);
      if (!Number.isFinite(rate) || rate < 0) {
        throw new BadRequestException('Interest rate must be a valid non-negative number');
      }
      interestOrRate = rate;
    }
    const investedDate = this.parseValidDate(dto.investedDate, 'investedDate');
    const maturityDate = dto.maturityDate ? this.parseValidDate(dto.maturityDate, 'maturityDate') : null;
    if (maturityDate && maturityDate.getTime() < investedDate.getTime()) {
      throw new BadRequestException('Maturity date cannot be earlier than investment date');
    }

    return this.prisma.investment.create({
      data: {
        userId,
        assetType: (dto.assetType || 'STOCK').toUpperCase(),
        platformName: (dto.platformName || 'Direct').trim(),
        planName: dto.planName.trim(),
        investedAmount,
        currentValue,
        interestOrRate,
        unitLabel: dto.unitLabel?.trim() || null,
        investedDate,
        maturityDate,
        notes: dto.notes?.trim() || null,
      },
    });
  }

  private buildDateRange(startDate?: string, endDate?: string) {
    if (!startDate && !endDate) return undefined;
    const dateFilter: any = {};
    if (startDate) {
      const s = new Date(startDate);
      if (!isNaN(s.getTime())) dateFilter.gte = s;
    }
    if (endDate) {
      const end = new Date(endDate);
      if (!isNaN(end.getTime())) {
        if (endDate.length <= 10) end.setHours(23, 59, 59, 999);
        dateFilter.lte = end;
      }
    }
    return Object.keys(dateFilter).length > 0 ? dateFilter : undefined;
  }

  async findAll(
    userId: string,
    query?: {
      assetType?: string;
      startDate?: string;
      endDate?: string;
      search?: string;
    },
  ) {
    const where: any = { userId };

    if (query?.assetType && query.assetType !== 'ALL') {
      where.assetType = query.assetType.toUpperCase();
    }

    const investedDate = this.buildDateRange(query?.startDate, query?.endDate);
    if (investedDate) where.investedDate = investedDate;

    if (query?.search && query.search.trim()) {
      const term = query.search.trim();
      where.OR = [
        { platformName: { contains: term, mode: 'insensitive' } },
        { planName: { contains: term, mode: 'insensitive' } },
        { notes: { contains: term, mode: 'insensitive' } },
      ];
    }

    return this.prisma.investment.findMany({
      where,
      orderBy: { investedDate: 'desc' },
    });
  }

  async getSummary(userId: string, query?: { startDate?: string; endDate?: string }) {
    const where: any = { userId };
    const investedDate = this.buildDateRange(query?.startDate, query?.endDate);
    if (investedDate) where.investedDate = investedDate;

    const investments = await this.prisma.investment.findMany({
      where,
      orderBy: { investedDate: 'desc' },
    });

    let totalInvested = 0;
    let totalCurrentValue = 0;

    const breakdownMap: Record<
      string,
      { invested: number; currentValue: number; count: number }
    > = {
      GOLD: { invested: 0, currentValue: 0, count: 0 },
      STOCK: { invested: 0, currentValue: 0, count: 0 },
      BOND: { invested: 0, currentValue: 0, count: 0 },
      FD: { invested: 0, currentValue: 0, count: 0 },
    };

    for (const inv of investments) {
      const invVal = inv.investedAmount || 0;
      const curVal = inv.currentValue !== null && inv.currentValue !== undefined
        ? inv.currentValue
        : invVal;

      totalInvested += invVal;
      totalCurrentValue += curVal;

      const typeKey = (inv.assetType || 'STOCK').toUpperCase();
      if (!breakdownMap[typeKey]) {
        breakdownMap[typeKey] = { invested: 0, currentValue: 0, count: 0 };
      }
      breakdownMap[typeKey].invested += invVal;
      breakdownMap[typeKey].currentValue += curVal;
      breakdownMap[typeKey].count += 1;
    }

    const totalGainLoss = totalCurrentValue - totalInvested;
    const totalGainLossPercent = totalInvested > 0
      ? Number(((totalGainLoss / totalInvested) * 100).toFixed(2))
      : 0;

    const assetBreakdown = Object.entries(breakdownMap).map(([assetType, stats]) => {
      const gainLoss = stats.currentValue - stats.invested;
      const gainLossPercent = stats.invested > 0
        ? Number(((gainLoss / stats.invested) * 100).toFixed(2))
        : 0;
      const percentageOfPortfolio = totalCurrentValue > 0
        ? Number(((stats.currentValue / totalCurrentValue) * 100).toFixed(1))
        : 0;

      return {
        assetType,
        invested: Math.round(stats.invested * 100) / 100,
        currentValue: Math.round(stats.currentValue * 100) / 100,
        count: stats.count,
        gainLoss: Math.round(gainLoss * 100) / 100,
        gainLossPercent,
        percentageOfPortfolio,
      };
    });

    return {
      totalInvested: Math.round(totalInvested * 100) / 100,
      totalCurrentValue: Math.round(totalCurrentValue * 100) / 100,
      totalGainLoss: Math.round(totalGainLoss * 100) / 100,
      totalGainLossPercent,
      assetBreakdown,
    };
  }

  async findOne(userId: string, id: string) {
    const inv = await this.prisma.investment.findFirst({ where: { id, userId } });
    if (!inv) throw new NotFoundException(`Investment ${id} not found`);
    return inv;
  }

  async update(userId: string, id: string, dto: UpdateInvestmentDto) {
    if (!dto) {
      throw new BadRequestException('Update payload is required');
    }
    const existing = await this.findOne(userId, id);
    const data: Record<string, any> = {};
    if (dto.assetType !== undefined) data.assetType = dto.assetType.toUpperCase();
    if (dto.platformName !== undefined) data.platformName = dto.platformName.trim();
    if (dto.planName !== undefined) {
      if (!dto.planName.trim()) throw new BadRequestException('Plan name is required');
      data.planName = dto.planName.trim();
    }
    if (dto.investedAmount !== undefined) {
      const amt = Number(dto.investedAmount);
      if (!Number.isFinite(amt) || amt <= 0) {
        throw new BadRequestException('Invested amount must be positive');
      }
      data.investedAmount = amt;
    }
    if (dto.currentValue !== undefined) {
      if (dto.currentValue === null) {
        data.currentValue = null;
      } else {
        const cur = Number(dto.currentValue);
        if (!Number.isFinite(cur) || cur < 0) {
          throw new BadRequestException('Current value must be a valid non-negative number');
        }
        data.currentValue = cur;
      }
    }
    if (dto.interestOrRate !== undefined) {
      if (dto.interestOrRate === null || String(dto.interestOrRate) === '') {
        data.interestOrRate = null;
      } else {
        const rate = Number(dto.interestOrRate);
        if (!Number.isFinite(rate) || rate < 0) {
          throw new BadRequestException('Interest rate must be a valid non-negative number');
        }
        data.interestOrRate = rate;
      }
    }
    if (dto.unitLabel !== undefined) data.unitLabel = dto.unitLabel?.trim() || null;
    const nextInvestedDate =
      dto.investedDate !== undefined
        ? this.parseValidDate(dto.investedDate, 'investedDate')
        : existing.investedDate;
    if (dto.investedDate !== undefined) data.investedDate = nextInvestedDate;

    const nextMaturityDate =
      dto.maturityDate !== undefined
        ? dto.maturityDate
          ? this.parseValidDate(dto.maturityDate, 'maturityDate')
          : null
        : existing.maturityDate;
    if (dto.maturityDate !== undefined) data.maturityDate = nextMaturityDate;
    if (nextMaturityDate && nextMaturityDate.getTime() < nextInvestedDate.getTime()) {
      throw new BadRequestException('Maturity date cannot be earlier than investment date');
    }
    if (dto.notes !== undefined) data.notes = dto.notes?.trim() || null;

    return this.prisma.investment.update({
      where: { id },
      data,
    });
  }

  async remove(userId: string, id: string) {
    await this.findOne(userId, id);
    return this.prisma.investment.delete({ where: { id } });
  }
}
