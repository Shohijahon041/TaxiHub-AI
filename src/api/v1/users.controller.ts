import { Controller, Get, Post, Body, Param, Put } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

@Controller('api/v1/users')
export class UsersV1Controller {
  constructor(private prisma: PrismaService) {}

  @Post('register')
  async register(@Body() body: { telegramId: string; username?: string; firstName?: string; lastName?: string }) {
    const existing = await this.prisma.user.findUnique({ where: { telegramId: body.telegramId } });
    if (existing) return existing;

    return this.prisma.user.create({
      data: {
        telegramId: body.telegramId,
        username: body.username ?? null,
        firstName: body.firstName ?? null,
        lastName: body.lastName ?? null,
      },
    });
  }

  @Get(':telegramId')
  async getProfile(@Param('telegramId') telegramId: string) {
    const user = await this.prisma.user.findUnique({
      where: { telegramId },
    });
    if (!user) return { error: 'Topilmadi' };

    const posts = await this.prisma.taxiPost.findMany({
      where: { userId: telegramId, status: 'active' },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });

    return { ...user, posts };
  }

  @Put(':telegramId')
  async updateProfile(
    @Param('telegramId') telegramId: string,
    @Body() body: { firstName?: string; lastName?: string; phone?: string; role?: string },
  ) {
    return this.prisma.user.update({
      where: { telegramId },
      data: body,
    });
  }

  @Get(':telegramId/stats')
  async getStats(@Param('telegramId') telegramId: string) {
    const user = await this.prisma.user.findUnique({ where: { telegramId } });
    if (!user) return { error: 'Topilmadi' };

    const [postCount, bookingCount, rating] = await Promise.all([
      this.prisma.taxiPost.count({ where: { userId: telegramId } }),
      this.prisma.booking.count({ where: { passengerId: user.id } }),
      this.prisma.rating.aggregate({ where: { toUserId: user.id }, _avg: { score: true }, _count: true }),
    ]);

    return { postCount, bookingCount, avgRating: rating._avg?.score ?? null, ratingCount: rating._count };
  }
}
