import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class RatingService {
  constructor(private prisma: PrismaService) {}

  async rate(fromUserId: number, toUserId: number, score: number, comment?: string) {
    if (score < 1 || score > 5) {
      throw new Error('Baholar 1 dan 5 gacha bo\'lishi kerak');
    }

    if (fromUserId === toUserId) {
      throw new Error('O\'zingizni baholay olmaysiz');
    }

    const existing = await this.prisma.rating.findFirst({
      where: {
        fromUserId,
        toUserId,
      },
    });

    if (existing) {
      return this.prisma.rating.update({
        where: { id: existing.id },
        data: { score, comment },
      });
    }

    return this.prisma.rating.create({
      data: {
        fromUserId,
        toUserId,
        score,
        comment,
      },
    });
  }

  async getAverageRating(userId: number): Promise<number> {
    const ratings = await this.prisma.rating.findMany({
      where: { toUserId: userId },
      select: { score: true },
    });

    if (ratings.length === 0) return 0;

    const avg = ratings.reduce((sum, r) => sum + r.score, 0) / ratings.length;
    return Math.round(avg * 10) / 10;
  }

  async getRatingSummary(userId: number) {
    const ratings = await this.prisma.rating.findMany({
      where: { toUserId: userId },
      include: {
        fromUser: {
          select: {
            username: true,
            firstName: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });

    const avg = await this.getAverageRating(userId);
    const count = ratings.length;

    const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const r of ratings) {
      distribution[r.score as keyof typeof distribution]++;
    }

    return { avg, count, distribution, recentRatings: ratings };
  }

  async formatRating(userId: number): Promise<string> {
    const summary = await this.getRatingSummary(userId);

    if (summary.count === 0) {
      return '⭐ Hali baholar yo\'q.';
    }

    const stars = '⭐'.repeat(Math.round(summary.avg));
    const lines = [
      `📊 Baholash natijalari:`,
      '',
      `${stars} ${summary.avg}/5 (${summary.count} ta baho)`,
      '',
      '5 ⭐: ' + '█'.repeat(summary.distribution[5]),
      '4 ⭐: ' + '█'.repeat(summary.distribution[4]),
      '3 ⭐: ' + '█'.repeat(summary.distribution[3]),
      '2 ⭐: ' + '█'.repeat(summary.distribution[2]),
      '1 ⭐: ' + '█'.repeat(summary.distribution[1]),
    ];

    if (summary.recentRatings.length > 0) {
      lines.push('', 'So\'nggi baholar:');
      summary.recentRatings.slice(0, 3).forEach((r) => {
        const name = r.fromUser.username
          ? `@${r.fromUser.username}`
          : r.fromUser.firstName ?? 'Noma\'lum';
        lines.push(`- ${name}: ${'⭐'.repeat(r.score)}${r.comment ? ` — ${r.comment}` : ''}`);
      });
    }

    return lines.join('\n');
  }
}
