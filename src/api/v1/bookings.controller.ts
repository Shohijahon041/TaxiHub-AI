import { Controller, Get, Post, Body, Param, Delete, ParseIntPipe } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

@Controller('api/v1/bookings')
export class BookingsV1Controller {
  constructor(private prisma: PrismaService) {}

  @Post()
  async create(@Body() body: {
    postId?: number;
    passengerTelegramId: string;
    fromCity: string;
    toCity: string;
    seats?: number;
    price?: number;
  }) {
    const passenger = await this.prisma.user.findUnique({ where: { telegramId: body.passengerTelegramId } });
    if (!passenger) return { error: 'Foydalanuvchi topilmadi' };

    let driverId: number | null = null;
    if (body.postId) {
      const post = await this.prisma.taxiPost.findUnique({ where: { id: body.postId } });
      if (post?.userId) {
        const driver = await this.prisma.user.findUnique({ where: { telegramId: post.userId } });
        driverId = driver?.id ?? null;
      }
    }

    const booking = await this.prisma.booking.create({
      data: {
        postId: body.postId ?? null,
        passengerId: passenger.id,
        driverId,
        fromCity: body.fromCity,
        toCity: body.toCity,
        seats: body.seats ?? 1,
        price: body.price ?? null,
        status: 'pending',
        date: new Date(),
      },
    });

    return booking;
  }

  @Get('user/:telegramId')
  async getByUser(@Param('telegramId') telegramId: string) {
    const user = await this.prisma.user.findUnique({ where: { telegramId } });
    if (!user) return { bookings: [] };

    return this.prisma.booking.findMany({
      where: {
        OR: [
          { passengerId: user.id },
          { driverId: user.id },
        ],
      },
      include: {
        post: { select: { id: true, text: true, car: true, seats: true } },
        driver: { select: { firstName: true, username: true, phone: true } },
        passenger: { select: { firstName: true, username: true, phone: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
  }

  @Delete(':id')
  async cancel(@Param('id', ParseIntPipe) id: number) {
    return this.prisma.booking.update({
      where: { id },
      data: { status: 'cancelled' },
    });
  }
}
