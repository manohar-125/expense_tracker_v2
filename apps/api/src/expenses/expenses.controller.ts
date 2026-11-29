import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
} from '@nestjs/common';
import { ExpensesService } from './expenses.service';
import { CurrentUser, AuthUserPayload } from '../auth/jwt-auth.guard';

@Controller('expenses')
export class ExpensesController {
  constructor(private expensesService: ExpensesService) {}

  @Get()
  async findAll(
    @CurrentUser() user: AuthUserPayload,
    @Query('month') month?: string,
    @Query('categoryId') categoryId?: string,
    @Query('subCategoryId') subCategoryId?: string,
    @Query('vendorId') vendorId?: string,
    @Query('paymentMethod') paymentMethod?: string,
    @Query('search') search?: string,
  ) {
    return this.expensesService.findAll(user.userId, {
      month,
      categoryId,
      subCategoryId,
      vendorId,
      paymentMethod,
      search,
    });
  }

  @Get('summary')
  async getSummary(
    @CurrentUser() user: AuthUserPayload,
    @Query('month') month?: string,
  ) {
    return this.expensesService.getSummary(user.userId, month);
  }

  @Get('export/csv')
  async exportCsv(
    @CurrentUser() user: AuthUserPayload,
    @Query('month') month?: string,
  ) {
    const csv = await this.expensesService.exportCsv(user.userId, month);
    return { csv, filename: `expenses-${month || 'all'}.csv` };
  }

  @Post('parse-text')
  async parseRawText(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: { text: string },
  ) {
    return this.expensesService.parseRawText(user.userId, body.text);
  }

  @Get(':id')
  async findOne(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    return this.expensesService.findOne(user.userId, id);
  }

  @Post()
  async create(
    @CurrentUser() user: AuthUserPayload,
    @Body()
    body: {
      expenseDate: string;
      categoryId: string;
      subCategoryId?: string;
      amount: number;
      description?: string;
      vendorId?: string;
      paymentMethod: string;
      paymentStatus?: string;
      billNumber?: string;
      notes?: string;
    },
  ) {
    return this.expensesService.create(user.userId, body);
  }

  @Put(':id')
  async update(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body()
    body: {
      expenseDate?: string;
      categoryId?: string;
      subCategoryId?: string;
      amount?: number;
      description?: string;
      vendorId?: string;
      paymentMethod?: string;
      paymentStatus?: string;
      billNumber?: string;
      notes?: string;
    },
  ) {
    return this.expensesService.update(user.userId, id, body);
  }

  @Delete(':id')
  async remove(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    return this.expensesService.remove(user.userId, id);
  }
}
