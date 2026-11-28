import { Controller, Get, Post, Put, Delete, Body, Param, Query } from '@nestjs/common';
import { CategoriesService } from './categories.service';

@Controller('categories')
export class CategoriesController {
  constructor(private categoriesService: CategoriesService) {}

  @Get()
  async findAll(@Query('includeArchived') includeArchived?: string) {
    return this.categoriesService.findAll(includeArchived === 'true');
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.categoriesService.findOne(id);
  }

  @Post()
  async createCategory(
    @Body()
    body: {
      name: string;
      icon?: string;
      color?: string;
      monthlyBudgetLimit?: number;
      sortOrder?: number;
    },
  ) {
    return this.categoriesService.createCategory(body);
  }

  @Put(':id')
  async updateCategory(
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
    return this.categoriesService.updateCategory(id, body);
  }

  @Delete(':id')
  async deleteCategory(
    @Param('id') id: string,
    @Query('reassignToId') reassignToId?: string,
  ) {
    return this.categoriesService.deleteCategory(id, reassignToId);
  }

  @Post('subcategories')
  async createSubCategory(
    @Body()
    body: {
      categoryId: string;
      name: string;
      icon?: string;
      color?: string;
      sortOrder?: number;
    },
  ) {
    return this.categoriesService.createSubCategory(body);
  }

  @Put('subcategories/:id')
  async updateSubCategory(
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
    return this.categoriesService.updateSubCategory(id, body);
  }

  @Delete('subcategories/:id')
  async deleteSubCategory(
    @Param('id') id: string,
    @Query('reassignToId') reassignToId?: string,
  ) {
    return this.categoriesService.deleteSubCategory(id, reassignToId);
  }
}
