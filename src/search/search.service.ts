import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class SearchService {
  constructor(
    private prisma: PrismaService,
  ) {}

  async drivers(from?: string, to?: string) {
    return this.prisma.taxiPost.findMany({
      where: {
        type: 'driver',

        ...(from && {
          fromCity: {
            contains: from,
            mode: 'insensitive',
          },
        }),

        ...(to && {
          toCity: {
            contains: to,
            mode: 'insensitive',
          },
        }),
      },

      orderBy: {
        createdAt: 'desc',
      },

      take: 20,
    });
  }

  async passengers(from?: string, to?: string) {
    return this.prisma.taxiPost.findMany({
      where: {
        type: 'passenger',

        ...(from && {
          fromCity: {
            contains: from,
            mode: 'insensitive',
          },
        }),

        ...(to && {
          toCity: {
            contains: to,
            mode: 'insensitive',
          },
        }),
      },

      orderBy: {
        createdAt: 'desc',
      },

      take: 20,
    });
  }
}