import { Controller, Get, Post, Put, Delete, Body, Param } from '@nestjs/common';
import { VendorsService } from './vendors.service';

@Controller('vendors')
export class VendorsController {
  constructor(private vendorsService: VendorsService) {}

  @Get()
  async findAll() {
    return this.vendorsService.findAll();
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.vendorsService.findOne(id);
  }

  @Post()
  async create(
    @Body()
    body: {
      name: string;
      email?: string;
      phone?: string;
      address?: string;
    },
  ) {
    return this.vendorsService.create(body);
  }

  @Put(':id')
  async update(
    @Param('id') id: string,
    @Body()
    body: {
      name?: string;
      email?: string;
      phone?: string;
      address?: string;
    },
  ) {
    return this.vendorsService.update(id, body);
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    return this.vendorsService.remove(id);
  }
}
