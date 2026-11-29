import { Controller, Get, Post, Put, Patch, Delete, Body, Param, Query } from '@nestjs/common';
import { SavingsService } from './savings.service';
import { CurrentUser, AuthUserPayload } from '../auth/jwt-auth.guard';

@Controller('savings')
export class SavingsController {
  constructor(private savingsService: SavingsService) {}

  @Get()
  async findAll(
    @CurrentUser() user: AuthUserPayload,
    @Query('month') month?: string,
  ) {
    return this.savingsService.findAll(user.userId, month);
  }

  @Get('stats')
  async getStats(
    @CurrentUser() user: AuthUserPayload,
    @Query('month') month?: string,
  ) {
    return this.savingsService.getStats(user.userId, month);
  }

  @Get(':id')
  async findOne(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    return this.savingsService.findOne(user.userId, id);
  }

  @Post()
  async create(
    @CurrentUser() user: AuthUserPayload,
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
    return this.savingsService.create(user.userId, body);
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: AuthUserPayload,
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
    return this.savingsService.update(user.userId, id, body);
  }

  @Put(':id')
  async updatePut(
    @CurrentUser() user: AuthUserPayload,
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
    return this.savingsService.update(user.userId, id, body);
  }

  @Delete(':id')
  async remove(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    return this.savingsService.remove(user.userId, id);
  }
}
