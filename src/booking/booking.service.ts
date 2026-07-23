import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class BookingService {
  private readonly logger = new Logger(BookingService.name);

  constructor(private prisma: PrismaService) {}

  async create(data: {
    passengerId: number;
    driverId?: number;
    postId?: number;
    fromCity: string;
    toCity: string;
    fromAddress?: string;
    toAddress?: string;
    date: Date;
    seats?: number;
    price?: number;
    note?: string;
  }) {
    return this.prisma.booking.create({
      data: {
        ...data,
        status: data.driverId ? 'pending' : 'searching',
      },
    });
  }

  async findById(id: number) {
    return this.prisma.booking.findUnique({ where: { id } });
  }

  async claimSeat(postId: number, passengerTelegramId: string): Promise<{
    success: boolean;
    message: string;
    booking?: any;
    isFull: boolean;
    remainingSeats: number;
    driverName?: string;
    fromCity?: string;
    toCity?: string;
    driverTelegramId?: string;
  }> {
    return await this.prisma.$transaction(async (tx) => {
      const post = await tx.taxiPost.findUnique({ where: { id: postId } });

      if (!post) {
        return { success: false, message: 'E\'lon topilmadi', isFull: false, remainingSeats: 0 };
      }

      if (post.type !== 'driver') {
        return { success: false, message: 'Faqat haydovchi e\'lonlarida joy olish mumkin', isFull: false, remainingSeats: 0 };
      }

      if (post.seats == null || post.seats <= 0) {
        return { success: false, message: 'Joylar allaqachon to\'ldi!', isFull: true, remainingSeats: 0 };
      }

      const existing = await tx.booking.findFirst({
        where: {
          postId,
          passenger: { telegramId: passengerTelegramId },
          status: { not: 'cancelled' },
        },
      });

      if (existing) {
        return { success: false, message: 'Siz allaqachon joy olgansiz!', isFull: false, remainingSeats: post.seats };
      }

      const passenger = await tx.user.findUnique({ where: { telegramId: passengerTelegramId } });
      if (!passenger) {
        return { success: false, message: 'Foydalanuvchi topilmadi', isFull: false, remainingSeats: post.seats };
      }

      const newSeats = post.seats - 1;
      const isFull = newSeats <= 0;

      await tx.taxiPost.update({
        where: { id: postId },
        data: { seats: Math.max(newSeats, 0) },
      });

      const booking = await tx.booking.create({
        data: {
          passengerId: passenger.id,
          driverId: post.userId ? Number(post.userId) : undefined,
          postId,
          fromCity: post.fromCity ?? '',
          toCity: post.toCity ?? '',
          date: new Date(),
          seats: 1,
          status: 'confirmed',
        },
      });

      const driverName = post.username ? `@${post.username}` : 'Haydovchi';

      return {
        success: true,
        message: isFull
          ? `✅ Joy olindi! Mashina to'ldi — barcha ${post.seats + 1} ta joy band.`
          : `✅ Joy olindi! ${newSeats} ta joy qoldi.`,
        booking,
        isFull,
        remainingSeats: Math.max(newSeats, 0),
        driverName,
        fromCity: post.fromCity,
        toCity: post.toCity,
        driverTelegramId: post.userId,
      } as any;
    });
  }

  async cancelSeat(bookingId: number, passengerTelegramId: string): Promise<{
    success: boolean;
    message: string;
    remainingSeats: number;
  }> {
    return await this.prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({ where: { id: bookingId } });

      if (!booking) {
        return { success: false, message: 'Bron topilmadi', remainingSeats: 0 };
      }

      const passenger = await tx.user.findUnique({ where: { telegramId: passengerTelegramId } });
      if (!passenger || booking.passengerId !== passenger.id) {
        return { success: false, message: 'Ruxsat yo\'q', remainingSeats: 0 };
      }

      if (booking.status === 'cancelled') {
        return { success: false, message: 'Bron allaqachon bekor qilingan', remainingSeats: 0 };
      }

      await tx.booking.update({
        where: { id: bookingId },
        data: { status: 'cancelled' },
      });

      let newSeats = 0;
      if (booking.postId) {
        const post = await tx.taxiPost.findUnique({ where: { id: booking.postId } });
        if (post && post.seats != null) {
          newSeats = post.seats + 1;
          await tx.taxiPost.update({
            where: { id: booking.postId },
            data: { seats: newSeats },
          });
        }
      }

      return {
        success: true,
        message: `❌ Bron bekor qildi. ${newSeats} ta joy qaytarildi.`,
        remainingSeats: newSeats,
      };
    });
  }

  async getBookedPassengers(postId: number) {
    return this.prisma.booking.findMany({
      where: { postId, status: { not: 'cancelled' } },
      include: { passenger: true },
    });
  }

  async accept(bookingId: number, driverId: number, price?: number) {
    return this.prisma.booking.update({
      where: { id: bookingId },
      data: {
        driverId,
        status: 'accepted',
        price,
      },
    });
  }

  async confirm(bookingId: number) {
    return this.prisma.booking.update({
      where: { id: bookingId },
      data: { status: 'confirmed' },
    });
  }

  async complete(bookingId: number) {
    return this.prisma.booking.update({
      where: { id: bookingId },
      data: { status: 'completed' },
    });
  }

  async cancel(bookingId: number) {
    return this.prisma.booking.update({
      where: { id: bookingId },
      data: { status: 'cancelled' },
    });
  }

  async findByPassenger(userId: number) {
    return this.prisma.booking.findMany({
      where: { passengerId: userId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
  }

  async findByDriver(userId: number) {
    return this.prisma.booking.findMany({
      where: { driverId: userId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
  }

  async findPending(fromCity?: string, toCity?: string) {
    return this.prisma.booking.findMany({
      where: {
        status: 'searching',
        ...(fromCity && { fromCity }),
        ...(toCity && { toCity }),
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
  }

  async getStats(userId: number) {
    const asPassenger = await this.prisma.booking.count({
      where: { passengerId: userId },
    });
    const asDriver = await this.prisma.booking.count({
      where: { driverId: userId },
    });
    const completed = await this.prisma.booking.count({
      where: {
        OR: [{ passengerId: userId }, { driverId: userId }],
        status: 'completed',
      },
    });

    return { asPassenger, asDriver, completed };
  }

  formatBooking(booking: any): string {
    const statusIcons: Record<string, string> = {
      searching: '🔍 Qidirilmoqda',
      pending: '⏳ Kutmoqda',
      accepted: '✅ Qabul qilindi',
      confirmed: '✔️ Tasdiqlangan',
      completed: '🏁 Tugallangan',
      cancelled: '❌ Bekor qilingan',
    };

    const lines = [
      `🎫 Bron #${booking.id}`,
      '',
      `📍 ${booking.fromCity} → ${booking.toCity}`,
      booking.fromAddress ? `🏠 ${booking.fromAddress}` : '',
      booking.toAddress ? `🏠 ${booking.toAddress}` : '',
      `📅 ${new Date(booking.date).toLocaleDateString('uz-UZ')}`,
      `💺 ${booking.seats} ta joy`,
      booking.price ? `💰 ${booking.price.toLocaleString()} so'm` : '',
      `📊 ${statusIcons[booking.status] ?? booking.status}`,
      booking.note ? `📝 ${booking.note}` : '',
    ].filter(Boolean);

    return lines.join('\n');
  }
}
