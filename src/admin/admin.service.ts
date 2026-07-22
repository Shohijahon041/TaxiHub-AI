import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../database/prisma.service';
import { SpamService } from '../spam/spam.service';

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);
  private adminIds: Set<string> = new Set();

  constructor(
    private config: ConfigService,
    private prisma: PrismaService,
    private spamService: SpamService,
  ) {
    const adminIds = this.config.get<string>('ADMIN_IDS');
    if (adminIds) {
      adminIds.split(',').forEach((id) => this.adminIds.add(id.trim()));
    }
  }

  isAdmin(telegramId: string): boolean {
    return this.adminIds.has(telegramId);
  }

  async getDashboard() {
    const totalUsers = await this.prisma.user.count();
    const totalPosts = await this.prisma.taxiPost.count();
    const activePosts = await this.prisma.taxiPost.count({ where: { status: 'active' } });
    const totalDrivers = await this.prisma.taxiPost.count({ where: { type: 'driver' } });
    const totalPassengers = await this.prisma.taxiPost.count({ where: { type: 'passenger' } });

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayPosts = await this.prisma.taxiPost.count({
      where: { createdAt: { gte: today } },
    });

    const spamStats = this.spamService.getStats();

    const recentPosts = await this.prisma.taxiPost.findMany({
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: {
        id: true,
        type: true,
        fromCity: true,
        toCity: true,
        createdAt: true,
      },
    });

    return {
      totalUsers,
      totalPosts,
      activePosts,
      totalDrivers,
      totalPassengers,
      todayPosts,
      spamStats,
      recentPosts,
    };
  }

  async getUserStats(telegramId: string) {
    const user = await this.prisma.user.findUnique({
      where: { telegramId },
      include: {
        posts: { orderBy: { createdAt: 'desc' }, take: 10 },
        _count: { select: { posts: true, receivedRatings: true } },
      },
    });

    return user;
  }

  async blockUser(telegramId: string) {
    await this.prisma.user.update({
      where: { telegramId },
      data: { isActive: false },
    });
    this.spamService.unblock(telegramId);
    return true;
  }

  async unblockUser(telegramId: string) {
    await this.prisma.user.update({
      where: { telegramId },
      data: { isActive: true },
    });
    return true;
  }

  async verifyUser(telegramId: string) {
    await this.prisma.user.update({
      where: { telegramId },
      data: { role: 'driver' },
    });
    return true;
  }

  async unverifyUser(telegramId: string) {
    await this.prisma.user.update({
      where: { telegramId },
      data: { role: 'user' },
    });
    return true;
  }

  async deleteUser(telegramId: string) {
    await this.prisma.taxiPost.deleteMany({ where: { userId: telegramId } });
    await this.prisma.user.delete({ where: { telegramId } });
    return true;
  }

  async listUsers(page: number = 1, limit: number = 10) {
    const skip = (page - 1) * limit;
    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.user.count(),
    ]);
    return { users, total, page, pages: Math.ceil(total / limit) };
  }

  async formatUserList(page: number = 1): Promise<string> {
    const { users, total, pages } = await this.listUsers(page);
    if (users.length === 0) return '📋 Foydalanuvchilar topilmadi.';

    const lines = [`👥 Foydalanuvchilar (${total} ta, sahifa ${page}/${pages}):`, ''];
    users.forEach((u, i) => {
      const role = u.role === 'driver' ? '🚖' : u.role === 'admin' ? '👑' : '👤';
      const active = u.isActive ? '' : ' 🚫BLOKLANGAN';
      const name = [u.firstName, u.lastName].filter(Boolean).join(' ') || 'Noma\'lum';
      const nick = u.username ? `@${u.username}` : '';
      lines.push(`${(page - 1) * 10 + i + 1}. ${role} ${name} ${nick}`);
      lines.push(`   ID: ${u.telegramId} | 📝 ${u.postCount} e'lon${active}`);
    });

    return lines.join('\n');
  }

  async deletePost(postId: number) {
    await this.prisma.taxiPost.delete({ where: { id: postId } });
    return true;
  }

  async cleanOldPosts(days: number = 7) {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);

    const result = await this.prisma.taxiPost.deleteMany({
      where: { createdAt: { lt: cutoff } },
    });

    return result.count;
  }

  async broadcastMessage(text: string) {
    const users = await this.prisma.user.findMany({
      where: { isActive: true },
      select: { telegramId: true },
    });

    return { totalUsers: users.length, users };
  }

  formatDashboard(dashboard: any): string {
    const lines = [
      '👑 Admin Panel — TaxiHub AI',
      '',
      '📊 Umumiy statistika:',
      `   👥 Foydalanuvchilar: ${dashboard.totalUsers}`,
      `   📝 E'lonlar: ${dashboard.totalPosts} (${dashboard.activePosts} faol)`,
      `   🚖 Haydovchilar: ${dashboard.totalDrivers}`,
      `   🧍 Yo'lovchilar: ${dashboard.totalPassengers}`,
      `   📅 Bugun: ${dashboard.todayPosts}`,
      '',
      '🛡️ Spam himoya:',
      `   🚫 Bloklangan: ${dashboard.spamStats.blocked}`,
      `   ⚠️ Ogohlantirilgan: ${dashboard.spamStats.warned}`,
      '',
      '📋 So\'nggi e\'lonlar:',
    ];

    dashboard.recentPosts.forEach((post: any) => {
      const date = new Date(post.createdAt).toLocaleDateString('uz-UZ');
      lines.push(`   ${post.type === 'driver' ? '🚖' : '🧍'} ${post.fromCity ?? '?'} → ${post.toCity ?? '?'} (${date})`);
    });

    return lines.join('\n');
  }
}
