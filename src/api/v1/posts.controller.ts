import { Controller, Get, Post, Body, Query, Param, ParseIntPipe } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

@Controller('api/v1/posts')
export class PostsV1Controller {
  constructor(private prisma: PrismaService) {}

  @Get()
  async list(
    @Query('type') type?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    const take = Math.min(Number(limit) || 20, 50);
    const skip = Number(offset) || 0;

    const where: any = { status: 'active' };
    if (type) where.type = type;
    if (from) {
      where.OR = [
        { fromCity: { contains: from, mode: 'insensitive' } },
        { pickupCities: { contains: from, mode: 'insensitive' } },
      ];
    }
    if (to) where.toCity = { contains: to, mode: 'insensitive' };

    const [posts, total] = await Promise.all([
      this.prisma.taxiPost.findMany({
        where,
        include: {
          user: {
            select: { telegramId: true, firstName: true, lastName: true, username: true, phone: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        take,
        skip,
      }),
      this.prisma.taxiPost.count({ where }),
    ]);

    return { posts, total, take, skip };
  }

  @Get(':id')
  async getOne(@Param('id', ParseIntPipe) id: number) {
    const post = await this.prisma.taxiPost.findUnique({
      where: { id },
      include: {
        user: {
          select: { telegramId: true, firstName: true, lastName: true, username: true, phone: true },
        },
      },
    });
    if (!post) return { error: 'Topilmadi' };
    return post;
  }

  @Get('route/:from/:to')
  async byRoute(
    @Param('from') from: string,
    @Param('to') to: string,
    @Query('type') type?: string,
  ) {
    const where: any = { status: 'active', type: type || 'driver' };

    where.OR = [
      {
        AND: [
          { fromCity: { contains: from, mode: 'insensitive' } },
          { toCity: { contains: to, mode: 'insensitive' } },
        ],
      },
      {
        AND: [
          { pickupCities: { contains: from, mode: 'insensitive' } },
          { toCity: { contains: to, mode: 'insensitive' } },
        ],
      },
    ];

    return this.prisma.taxiPost.findMany({
      where,
      include: {
        user: {
          select: { telegramId: true, firstName: true, lastName: true, username: true, phone: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
  }
}
