import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class UserService {
  constructor(private prisma: PrismaService) {}

  async findOrCreate(data: {
    telegramId: string;
    username?: string;
    firstName?: string;
    lastName?: string;
    languageCode?: string;
  }) {
    const existing = await this.prisma.user.findUnique({
      where: { telegramId: data.telegramId },
    });

    if (existing) {
      return this.prisma.user.update({
        where: { id: existing.id },
        data: {
          username: data.username ?? existing.username,
          firstName: data.firstName ?? existing.firstName,
          lastName: data.lastName ?? existing.lastName,
          languageCode: data.languageCode ?? existing.languageCode,
        },
      });
    }

    return this.prisma.user.create({
      data: {
        telegramId: data.telegramId,
        username: data.username,
        firstName: data.firstName,
        lastName: data.lastName,
        languageCode: data.languageCode,
      },
    });
  }

  async findById(id: number) {
    return this.prisma.user.findUnique({ where: { id } });
  }

  async findByTelegramId(telegramId: string) {
    return this.prisma.user.findUnique({
      where: { telegramId },
    });
  }

  async getProfile(telegramId: string) {
    const user = await this.prisma.user.findUnique({
      where: { telegramId },
      include: {
        _count: {
          select: {
            posts: true,
            givenRatings: true,
            receivedRatings: true,
            favoriteRoutes: true,
          },
        },
        receivedRatings: {
          select: {
            score: true,
          },
        },
      },
    });

    if (!user) return null;

    const avgRating =
      user.receivedRatings.length > 0
        ? user.receivedRatings.reduce((sum, r) => sum + r.score, 0) /
          user.receivedRatings.length
        : 0;

    return {
      ...user,
      avgRating: Math.round(avgRating * 10) / 10,
      postCount: user._count.posts,
      ratingCount: user._count.receivedRatings,
      favoriteCount: user._count.favoriteRoutes,
    };
  }

  async incrementPostCount(telegramId: string) {
    return this.prisma.user.update({
      where: { telegramId },
      data: {
        postCount: { increment: 1 },
      },
    });
  }

  async setRole(telegramId: string, role: string) {
    return this.prisma.user.update({
      where: { telegramId },
      data: { role },
    });
  }
}
