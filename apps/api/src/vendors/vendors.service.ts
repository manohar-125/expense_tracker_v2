import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

@Injectable()
export class VendorsService {
  constructor(private prisma: PrismaService) {}

  async findAll(userId: string) {
    return this.prisma.vendor.findMany({
      where: { userId, deletedAt: null },
      orderBy: { name: 'asc' },
    });
  }

  async findOne(userId: string, id: string) {
    const vendor = await this.prisma.vendor.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!vendor) throw new NotFoundException('Vendor not found');
    return vendor;
  }

  async create(
    userId: string,
    data: {
      name: string;
      email?: string;
      phone?: string;
      address?: string;
    },
  ) {
    return this.prisma.vendor.create({
      data: {
        userId,
        name: data.name,
        email: data.email,
        phone: data.phone,
        address: data.address,
      },
    });
  }

  async update(
    userId: string,
    id: string,
    data: {
      name?: string;
      email?: string;
      phone?: string;
      address?: string;
    },
  ) {
    await this.findOne(userId, id);
    return this.prisma.vendor.update({
      where: { id },
      data,
    });
  }

  async remove(userId: string, id: string) {
    await this.findOne(userId, id);
    return this.prisma.vendor.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}
