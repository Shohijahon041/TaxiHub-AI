import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class GroupService {
  private readonly logger = new Logger(GroupService.name);

  constructor(private prisma: PrismaService) {}

  async onBotAddedToGroup(chatId: string, title: string, type: string) {
    const existing = await this.prisma.botGroup.findUnique({
      where: { telegramId: chatId },
    });

    if (existing) {
      return this.prisma.botGroup.update({
        where: { id: existing.id },
        data: { isActive: true, title },
      });
    }

    this.logger.log(`🆕 Yangi guruh: ${title} (${chatId})`);

    return this.prisma.botGroup.create({
      data: {
        telegramId: chatId,
        title,
        type,
      },
    });
  }

  async onBotRemovedFromGroup(chatId: string) {
    return this.prisma.botGroup.updateMany({
      where: { telegramId: chatId },
      data: { isActive: false },
    });
  }

  async incrementMessageCount(chatId: string, isTaxi: boolean) {
    return this.prisma.botGroup.updateMany({
      where: { telegramId: chatId },
      data: {
        messageCount: { increment: 1 },
        ...(isTaxi ? { taxiCount: { increment: 1 } } : {}),
        lastMessageAt: new Date(),
      },
    });
  }

  async getActiveGroups() {
    return this.prisma.botGroup.findMany({
      where: { isActive: true },
      orderBy: { messageCount: 'desc' },
    });
  }

  async getGroupStats(chatId: string) {
    return this.prisma.botGroup.findUnique({
      where: { telegramId: chatId },
    });
  }

  async getAllGroups() {
    return this.prisma.botGroup.findMany({
      orderBy: { addedAt: 'desc' },
    });
  }

  async getActiveCount() {
    return this.prisma.botGroup.count({
      where: { isActive: true },
    });
  }

  async getTotalMessages() {
    const result = await this.prisma.botGroup.aggregate({
      _sum: { messageCount: true, taxiCount: true },
    });
    return {
      totalMessages: result._sum.messageCount ?? 0,
      totalTaxi: result._sum.taxiCount ?? 0,
    };
  }

  formatGroupList(groups: any[]): string {
    const lines = [
      `📋 Guruhlar ro'yxati (${groups.length} ta):`,
      '',
    ];

    groups.filter(g => g.isActive).forEach((g, i) => {
      lines.push(`${i + 1}. ${g.title}`);
      lines.push(`   📝 Xabarlar: ${g.messageCount} | 🚕 Taxi: ${g.taxiCount}`);
    });

    const inactive = groups.filter(g => !g.isActive);
    if (inactive.length > 0) {
      lines.push('', `⛔ Chiqarilgan: ${inactive.length} ta`);
    }

    return lines.join('\n');
  }

  async getGroupRoutes(chatId: string) {
    const posts = await this.prisma.taxiPost.groupBy({
      by: ['fromCity', 'toCity', 'type'],
      where: { chatId },
      _count: { id: true },
      orderBy: { _count: { id: 'desc' } },
      take: 20,
    });
    return posts;
  }

  async getAllGroupRoutes() {
    const posts = await this.prisma.taxiPost.groupBy({
      by: ['groupName', 'fromCity', 'toCity', 'type'],
      _count: { id: true },
      orderBy: { _count: { id: 'desc' } },
      take: 50,
    });
    return posts;
  }

  async formatGroupRoutes(groupName?: string): Promise<string> {
    const where = groupName ? { groupName } : {};
    const posts = await this.prisma.taxiPost.groupBy({
      by: ['fromCity', 'toCity', 'type'],
      where,
      _count: { id: true },
      orderBy: { _count: { id: 'desc' } },
      take: 20,
    });

    if (posts.length === 0) return '📊 Hozircha yo\'nalish ma\'lumotlari yo\'q.';

    const lines = [
      `📊 Yo'nalishlar tahlili${groupName ? ` (${groupName})` : ''}:`,
      '',
    ];

    const byType = {
      driver: posts.filter(p => p.type === 'driver'),
      passenger: posts.filter(p => p.type === 'passenger'),
    };

    if (byType.driver.length > 0) {
      lines.push('🚖 Haydovchilar yo\'nalishlari:');
      byType.driver.slice(0, 10).forEach((p, i) => {
        lines.push(`   ${i + 1}. ${p.fromCity} → ${p.toCity} (${p._count.id} ta)`);
      });
      lines.push('');
    }

    if (byType.passenger.length > 0) {
      lines.push('🧍 Yo\'lovchilar yo\'nalishlari:');
      byType.passenger.slice(0, 10).forEach((p, i) => {
        lines.push(`   ${i + 1}. ${p.fromCity} → ${p.toCity} (${p._count.id} ta)`);
      });
    }

    return lines.join('\n');
  }
}
