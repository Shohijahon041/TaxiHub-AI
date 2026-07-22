import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class FavoritesService {
  constructor(private prisma: PrismaService) {}

  async add(userId: number, fromCity: string, toCity: string) {
    const existing = await this.prisma.favoriteRoute.findUnique({
      where: {
        userId_fromCity_toCity: {
          userId,
          fromCity,
          toCity,
        },
      },
    });

    if (existing) {
      return existing;
    }

    return this.prisma.favoriteRoute.create({
      data: { userId, fromCity, toCity },
    });
  }

  async remove(userId: number, fromCity: string, toCity: string) {
    return this.prisma.favoriteRoute.deleteMany({
      where: { userId, fromCity, toCity },
    });
  }

  async getByUser(userId: number) {
    return this.prisma.favoriteRoute.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async toggle(userId: number, fromCity: string, toCity: string) {
    const existing = await this.prisma.favoriteRoute.findUnique({
      where: {
        userId_fromCity_toCity: {
          userId,
          fromCity,
          toCity,
        },
      },
    });

    if (existing) {
      await this.remove(userId, fromCity, toCity);
      return { action: 'removed' };
    }

    await this.add(userId, fromCity, toCity);
    return { action: 'added' };
  }

  async formatFavorites(userId: number): Promise<string> {
    const favorites = await this.getByUser(userId);

    if (favorites.length === 0) {
      return '⭐ Sevimli yo\'nalishlar yo\'q.\n\nSevimli qo\'shish uchun: /favorite [shahar] [shahar]';
    }

    const lines = ['⭐ Sevimli yo\'nalishlar:', ''];

    favorites.forEach((f, i) => {
      const bellIcon = f.notify ? '🔔' : '🔕';
      lines.push(`${i + 1}. ${f.fromCity} → ${f.toCity} ${bellIcon}`);
    });

    lines.push('', 'O\'chirish uchun: /favorite [shahar] [shahar]');

    return lines.join('\n');
  }
}
