import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class PostsService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  async create(data: any) {
    return this.prisma.taxiPost.create({
      data,
    });
  }

  async findDuplicate(
    phone: string | null,
    fromCity: string | null,
    toCity: string | null,
    type: string,
  ) {
    if (!phone) return null;

    return this.prisma.taxiPost.findFirst({
      where: {
        phone,
        fromCity,
        toCity,
        type,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async totalToday() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return this.prisma.taxiPost.count({
      where: {
        createdAt: { gte: today },
      },
    });
  }

  async totalDrivers() {
    return this.prisma.taxiPost.count({
      where: { type: 'driver' },
    });
  }

  async totalPassengers() {
    return this.prisma.taxiPost.count({
      where: { type: 'passenger' },
    });
  }

  async findByUser(telegramId: string) {
    return this.prisma.taxiPost.findMany({
      where: { userId: telegramId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
  }

  async deleteOld(days: number = 7) {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);

    return this.prisma.taxiPost.deleteMany({
      where: {
        createdAt: { lt: cutoff },
      },
    });
  }
}
