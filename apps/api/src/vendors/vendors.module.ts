import { Module } from '@nestjs/common';
import { VendorsService } from './vendors.service';
import { VendorsController } from './vendors.controller';
import { PrismaService } from '../prisma.service';

@Module({
  providers: [VendorsService, PrismaService],
  controllers: [VendorsController],
  exports: [VendorsService],
})
export class VendorsModule {}
