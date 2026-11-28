import { Controller, Get, Post, Body, Query } from '@nestjs/common';
import { BudgetsService } from './budgets.service';

@Controller('budgets')
export class BudgetsController {
  constructor(private budgetsService: BudgetsService) {}

  @Get()
  async getBudget(@Query('month') month?: string) {
    return this.budgetsService.getBudget(month);
  }

  @Post()
  async setBudget(
    @Body()
    body: {
      month: string;
      totalBudget: number;
      rolloverUnused?: boolean;
      categoryBudgets?: { categoryId: string; allocatedAmount: number }[];
    },
  ) {
    return this.budgetsService.upsertBudget(body);
  }
}
