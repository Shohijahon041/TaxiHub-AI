import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);

  constructor(private prisma: PrismaService) {}

  async create(data: {
    userId: number;
    type: string;
    title: string;
    message: string;
    data?: any;
  }) {
    return this.prisma.notification.create({ data });
  }

  async notifyMatch(userId: number, matchData: {
    fromCity: string;
    toCity: string;
    type: string;
    phone?: string;
    car?: string;
  }) {
    const oppositeType = matchData.type === 'driver' ? 'yo\'lovchi' : 'haydovchi';

    return this.create({
      userId,
      type: 'match',
      title: '🚕 Mos topildi!',
      message: `${matchData.fromCity} → ${matchData.toCity} yo'nalishida ${oppositeType} topildi.`,
      data: matchData,
    });
  }

  async getUnread(userId: number) {
    return this.prisma.notification.findMany({
      where: {
        userId,
        isRead: false,
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
  }

  async getUnreadCount(userId: number) {
    return this.prisma.notification.count({
      where: {
        userId,
        isRead: false,
      },
    });
  }

  async markAsRead(notificationId: number) {
    return this.prisma.notification.update({
      where: { id: notificationId },
      data: { isRead: true },
    });
  }

  async markAllAsRead(userId: number) {
    return this.prisma.notification.updateMany({
      where: {
        userId,
        isRead: false,
      },
      data: { isRead: true },
    });
  }

  async formatUnreadNotifications(userId: number): Promise<string> {
    const notifications = await this.getUnread(userId);

    if (notifications.length === 0) {
      return '🔔 Yangi xabar yo\'q.';
    }

    const lines = ['🔔 O\'qilmagan xabarlar:', ''];

    notifications.slice(0, 5).forEach((n, i) => {
      lines.push(`${i + 1}. ${n.title}`);
      lines.push(`   ${n.message}`);
      lines.push('');
    });

    if (notifications.length > 5) {
      lines.push(`... va yana ${notifications.length - 5} ta xabar`);
    }

    return lines.join('\n');
  }
}
