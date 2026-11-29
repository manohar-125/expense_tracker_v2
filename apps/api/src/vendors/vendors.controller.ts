import { Controller, Get, Post, Put, Delete, Body, Param } from '@nestjs/common';
import { VendorsService } from './vendors.service';
import { CurrentUser, AuthUserPayload } from '../auth/jwt-auth.guard';

@Controller('vendors')
export class VendorsController {
  constructor(private vendorsService: VendorsService) {}

  @Get()
  async findAll(@CurrentUser() user: AuthUserPayload) {
    return this.vendorsService.findAll(user.userId);
  }

  @Get(':id')
  async findOne(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    return this.vendorsService.findOne(user.userId, id);
  }

  @Post()
  async create(
    @CurrentUser() user: AuthUserPayload,
    @Body()
    body: {
      name: string;
      email?: string;
      phone?: string;
      address?: string;
    },
  ) {
    return this.vendorsService.create(user.userId, body);
  }

  @Put(':id')
  async update(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body()
    body: {
      name?: string;
      email?: string;
      phone?: string;
      address?: string;
    },
  ) {
    return this.vendorsService.update(user.userId, id, body);
  }

  @Delete(':id')
  async remove(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    return this.vendorsService.remove(user.userId, id);
  }
}
