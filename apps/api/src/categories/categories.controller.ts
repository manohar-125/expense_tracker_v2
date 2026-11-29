import { Controller, Get, Post, Put, Delete, Body, Param, Query } from '@nestjs/common';
import { CategoriesService } from './categories.service';
import { CurrentUser, AuthUserPayload } from '../auth/jwt-auth.guard';

@Controller('categories')
export class CategoriesController {
  constructor(private categoriesService: CategoriesService) {}

  @Get()
  async findAll(
    @CurrentUser() user: AuthUserPayload,
    @Query('includeArchived') includeArchived?: string,
  ) {
    return this.categoriesService.findAll(user.userId, includeArchived === 'true');
  }

  @Get(':id')
  async findOne(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    return this.categoriesService.findOne(user.userId, id);
  }

  @Post()
  async createCategory(
    @CurrentUser() user: AuthUserPayload,
    @Body()
    body: {
      name: string;
      icon?: string;
      color?: string;
      monthlyBudgetLimit?: number;
      sortOrder?: number;
    },
  ) {
    return this.categoriesService.createCategory(user.userId, body);
  }

  @Put(':id')
  async updateCategory(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body()
    body: {
      name?: string;
      icon?: string;
      color?: string;
      monthlyBudgetLimit?: number;
      isArchived?: boolean;
      sortOrder?: number;
    },
  ) {
    return this.categoriesService.updateCategory(user.userId, id, body);
  }

  @Delete(':id')
  async deleteCategory(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Query('reassignToId') reassignToId?: string,
  ) {
    return this.categoriesService.deleteCategory(user.userId, id, reassignToId);
  }

  @Post('subcategories')
  async createSubCategory(
    @CurrentUser() user: AuthUserPayload,
    @Body()
    body: {
      categoryId: string;
      name: string;
      icon?: string;
      color?: string;
      sortOrder?: number;
    },
  ) {
    return this.categoriesService.createSubCategory(user.userId, body);
  }

  @Put('subcategories/:id')
  async updateSubCategory(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body()
    body: {
      name?: string;
      icon?: string;
      color?: string;
      isArchived?: boolean;
      sortOrder?: number;
    },
  ) {
    return this.categoriesService.updateSubCategory(user.userId, id, body);
  }

  @Delete('subcategories/:id')
  async deleteSubCategory(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Query('reassignToId') reassignToId?: string,
  ) {
    return this.categoriesService.deleteSubCategory(user.userId, id, reassignToId);
  }
}
