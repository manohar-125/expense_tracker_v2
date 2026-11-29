import { Controller, Get, Post, Body, Query } from '@nestjs/common';
import { BudgetsService } from './budgets.service';
import { CurrentUser, AuthUserPayload } from '../auth/jwt-auth.guard';

@Controller('budgets')
export class BudgetsController {
  constructor(private budgetsService: BudgetsService) {}

  @Get()
  async getBudget(
    @CurrentUser() user: AuthUserPayload,
    @Query('month') month?: string,
  ) {
    return this.budgetsService.getBudget(user.userId, month);
  }

  @Post()
  async setBudget(
    @CurrentUser() user: AuthUserPayload,
    @Body()
    body: {
      month: string;
      totalBudget: number;
      rolloverUnused?: boolean;
      categoryBudgets?: { categoryId: string; allocatedAmount: number }[];
    },
  ) {
    return this.budgetsService.upsertBudget(user.userId, body);
  }
}
