import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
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
    if (!data?.name?.trim()) {
      throw new BadRequestException('Vendor name is required');
    }
    const cleanName = data.name.trim();
    const duplicate = await this.prisma.vendor.findFirst({
      where: { userId, name: { equals: cleanName, mode: 'insensitive' }, deletedAt: null },
    });
    if (duplicate) {
      throw new BadRequestException(`Vendor "${cleanName}" already exists`);
    }
    return this.prisma.vendor.create({
      data: {
        userId,
        name: cleanName,
        email: data.email?.trim() || null,
        phone: data.phone?.trim() || null,
        address: data.address?.trim() || null,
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
    if (!data) {
      throw new BadRequestException('Update payload is required');
    }
    await this.findOne(userId, id);
    const updateData: Record<string, any> = {};
    if (data.name !== undefined) {
      const cleanName = data.name.trim();
      if (!cleanName) throw new BadRequestException('Vendor name cannot be empty');
      const duplicate = await this.prisma.vendor.findFirst({
        where: {
          userId,
          id: { not: id },
          name: { equals: cleanName, mode: 'insensitive' },
          deletedAt: null,
        },
      });
      if (duplicate) throw new BadRequestException(`Vendor "${cleanName}" already exists`);
      updateData.name = cleanName;
    }
    if (data.email !== undefined) updateData.email = data.email?.trim() || null;
    if (data.phone !== undefined) updateData.phone = data.phone?.trim() || null;
    if (data.address !== undefined) updateData.address = data.address?.trim() || null;

    return this.prisma.vendor.update({
      where: { id },
      data: updateData,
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
