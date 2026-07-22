import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class AdvertisementService {
  private readonly logger = new Logger(AdvertisementService.name);

  constructor(private prisma: PrismaService) {}

  async create(data: {
    userId: number;
    title: string;
    text: string;
    imageUrl?: string;
    type?: string;
    targetCities?: string[];
    durationDays?: number;
  }) {
    const endDate = new Date();
    endDate.setDate(endDate.getDate() + (data.durationDays ?? 7));

    return this.prisma.advertisement.create({
      data: {
        userId: data.userId,
        title: data.title,
        text: data.text,
        imageUrl: data.imageUrl,
        type: data.type ?? 'normal',
        targetCities: data.targetCities?.join(','),
        endDate,
      },
    });
  }

  async getActiveAds(city?: string) {
    return this.prisma.advertisement.findMany({
      where: {
        status: 'active',
        endDate: { gte: new Date() },
        ...(city && {
          OR: [
            { targetCities: null },
            { targetCities: { contains: city } },
          ],
        }),
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });
  }

  async incrementViews(id: number) {
    return this.prisma.advertisement.update({
      where: { id },
      data: { views: { increment: 1 } },
    });
  }

  async incrementClicks(id: number) {
    return this.prisma.advertisement.update({
      where: { id },
      data: { clicks: { increment: 1 } },
    });
  }

  async getTopAds(limit: number = 5) {
    return this.prisma.advertisement.findMany({
      where: {
        status: 'active',
        endDate: { gte: new Date() },
      },
      orderBy: { views: 'desc' },
      take: limit,
    });
  }

  async getUserAds(userId: number) {
    return this.prisma.advertisement.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async pauseAd(id: number) {
    return this.prisma.advertisement.update({
      where: { id },
      data: { status: 'paused' },
    });
  }

  async resumeAd(id: number) {
    return this.prisma.advertisement.update({
      where: { id },
      data: { status: 'active' },
    });
  }

  async deleteAd(id: number) {
    return this.prisma.advertisement.delete({ where: { id } });
  }

  formatAd(ad: any): string {
    const lines = [
      `📢 ${ad.title}`,
      '',
      ad.text,
      '',
      `👀 Ko'rishlar: ${ad.views} | 👆 Bosishlar: ${ad.clicks}`,
      ad.targetCities ? `📍 Shaharlar: ${ad.targetCities}` : '',
      `📅 Muddat: ${new Date(ad.endDate).toLocaleDateString('uz-UZ')} gacha`,
    ];

    return lines.join('\n');
  }
}
