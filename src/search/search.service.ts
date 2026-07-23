import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { MemoryCache } from '../common/cache/memory-cache';

@Injectable()
export class SearchService {
  private cache = new MemoryCache<any[]>(30);

  constructor(
    private prisma: PrismaService,
  ) {}

  async findMatches(input: { type: string; fromCity?: string | null; toCity?: string | null }) {
    if (input.type === 'driver') {
      return this.drivers(input.fromCity ?? undefined, input.toCity ?? undefined);
    }
    return this.passengers(input.fromCity ?? undefined, input.toCity ?? undefined);
  }

  async drivers(from?: string, to?: string) {
    const cacheKey = `drivers:${from ?? ''}:${to ?? ''}`;
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;

    const results = await this.prisma.taxiPost.findMany({
      where: {
        type: 'driver',
        status: 'active',
        ...(from && {
          OR: [
            { fromCity: { contains: from, mode: 'insensitive' } },
            { pickupCities: { contains: from, mode: 'insensitive' } },
          ],
        }),
        ...(to && {
          toCity: {
            contains: to,
            mode: 'insensitive',
          },
        }),
      },
      include: {
        user: {
          select: {
            firstName: true,
            lastName: true,
            username: true,
            phone: true,
            role: true,
            postCount: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    this.cache.set(cacheKey, results, 30);
    return results;
  }

  async passengers(from?: string, to?: string) {
    const cacheKey = `passengers:${from ?? ''}:${to ?? ''}`;
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;

    const results = await this.prisma.taxiPost.findMany({
      where: {
        type: 'passenger',
        status: 'active',
        ...(from && {
          OR: [
            { fromCity: { contains: from, mode: 'insensitive' } },
            { pickupCities: { contains: from, mode: 'insensitive' } },
          ],
        }),
        ...(to && {
          toCity: {
            contains: to,
            mode: 'insensitive',
          },
        }),
      },
      include: {
        user: {
          select: {
            firstName: true,
            lastName: true,
            username: true,
            phone: true,
            role: true,
            postCount: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    this.cache.set(cacheKey, results, 30);
    return results;
  }

  invalidateCache(): void {
    this.cache.deletePattern('drivers:');
    this.cache.deletePattern('passengers:');
  }

  clearCache(): void {
    this.cache.clear();
  }
}
