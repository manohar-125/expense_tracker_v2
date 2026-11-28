import { Controller, Get, Post, Put, Patch, Delete, Body, Param, Query } from '@nestjs/common';
import { SavingsService } from './savings.service';

@Controller('savings')
export class SavingsController {
  constructor(private savingsService: SavingsService) {}

  @Get()
  async findAll(@Query('month') month?: string) {
    return this.savingsService.findAll(month);
  }

  @Get('stats')
  async getStats(@Query('month') month?: string) {
    return this.savingsService.getStats(month);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.savingsService.findOne(id);
  }

  @Post()
  async create(
    @Body()
    body: {
      amount: number;
      title: string;
      temptationSource?: string;
      categoryId: string;
      subCategoryId?: string;
      savedAt?: string;
      notes?: string;
    },
  ) {
    return this.savingsService.create(body);
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body()
    body: {
      amount?: number;
      title?: string;
      temptationSource?: string;
      categoryId?: string;
      subCategoryId?: string;
      savedAt?: string;
      notes?: string;
    },
  ) {
    return this.savingsService.update(id, body);
  }

  @Put(':id')
  async updatePut(
    @Param('id') id: string,
    @Body()
    body: {
      amount?: number;
      title?: string;
      temptationSource?: string;
      categoryId?: string;
      subCategoryId?: string;
      savedAt?: string;
      notes?: string;
    },
  ) {
    return this.savingsService.update(id, body);
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    return this.savingsService.remove(id);
  }
}
