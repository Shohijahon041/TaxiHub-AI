import { Controller, Get, Query } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { CITIES, REGION_CITIES } from '../../common/cities';

@Controller('api/v1/search')
export class SearchV1Controller {
  constructor(private prisma: PrismaService) {}

  @Get('cities')
  getCities() {
    return { cities: CITIES, regions: REGION_CITIES };
  }

  @Get()
  async search(
    @Query('q') q?: string,
    @Query('type') type?: string,
  ) {
    if (!q || q.length < 2) return { results: [] };

    const where: any = { status: 'active' };
    if (type) where.type = type;
    where.OR = [
      { fromCity: { contains: q, mode: 'insensitive' } },
      { toCity: { contains: q, mode: 'insensitive' } },
      { pickupCities: { contains: q, mode: 'insensitive' } },
      { text: { contains: q, mode: 'insensitive' } },
      { car: { contains: q, mode: 'insensitive' } },
    ];

    const results = await this.prisma.taxiPost.findMany({
      where,
      include: {
        user: {
          select: { telegramId: true, firstName: true, lastName: true, username: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    return { results };
  }
}
