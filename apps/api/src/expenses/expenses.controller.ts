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

@Controller('expenses')
export class ExpensesController {
  constructor(private expensesService: ExpensesService) {}

  @Get()
  async findAll(
    @Query('month') month?: string,
    @Query('categoryId') categoryId?: string,
    @Query('subCategoryId') subCategoryId?: string,
    @Query('vendorId') vendorId?: string,
    @Query('paymentMethod') paymentMethod?: string,
    @Query('search') search?: string,
  ) {
    return this.expensesService.findAll({ month, categoryId, subCategoryId, vendorId, paymentMethod, search });
  }

  @Get('summary')
  async getSummary(@Query('month') month?: string) {
    return this.expensesService.getSummary(month);
  }

  @Get('export/csv')
  async exportCsv(@Query('month') month?: string) {
    const csv = await this.expensesService.exportCsv(month);
    return { csv, filename: `expenses-${month || 'all'}.csv` };
  }

  @Post('parse-text')
  async parseRawText(@Body() body: { text: string }) {
    return this.expensesService.parseRawText(body.text);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.expensesService.findOne(id);
  }

  @Post()
  async create(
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
    return this.expensesService.create(body);
  }

  @Put(':id')
  async update(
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
    return this.expensesService.update(id, body);
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    return this.expensesService.remove(id);
  }
}
