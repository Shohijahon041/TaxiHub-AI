import { Controller, Get } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

@Controller('api/v1/stats')
export class StatsV1Controller {
  constructor(private prisma: PrismaService) {}

  @Get()
  async getStats() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [totalUsers, totalPosts, todayPosts, totalDrivers, totalPassengers] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.taxiPost.count({ where: { status: 'active' } }),
      this.prisma.taxiPost.count({ where: { createdAt: { gte: today } } }),
      this.prisma.taxiPost.count({ where: { type: 'driver', status: 'active' } }),
      this.prisma.taxiPost.count({ where: { type: 'passenger', status: 'active' } }),
    ]);

    const recentPosts = await this.prisma.taxiPost.findMany({
      where: { status: 'active' },
      include: {
        user: {
          select: { firstName: true, lastName: true, username: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });

    return {
      totalUsers,
      totalPosts,
      todayPosts,
      totalDrivers,
      totalPassengers,
      recentPosts,
    };
  }
}
