import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { CITIES } from '../common/cities';
import { CARS } from '../common/cars';

export interface DriverProfileData {
  carModel?: string;
  carColor?: string;
  carYear?: number;
  carPlate?: string;
  carPhoto?: string;
  hasAc?: boolean;
  hasComfort?: boolean;
  hasBagaj?: boolean;
  hasTomBagaj?: boolean;
  hasTinting?: boolean;
  mainRoutes?: string;
  workingHours?: string;
  isUrgentNow?: boolean;
  experience?: number;
  maxPassengers?: number;
  description?: string;
}

export interface PassengerProfileData {
  preferredCar?: string;
  comfortLevel?: string;
  mainRoutes?: string;
  regularTimes?: string;
  isUrgentNow?: boolean;
  needsLuggage?: boolean;
  needsTomBagaj?: boolean;
  needsAc?: boolean;
  isSmokingOk?: boolean;
  isPetsOk?: boolean;
  isMusicOk?: boolean;
  description?: string;
}

@Injectable()
export class ProfileService {
  private readonly logger = new Logger(ProfileService.name);

  constructor(private readonly prisma: PrismaService) {}

  async getDriverProfile(telegramId: string) {
    const user = await this.prisma.user.findUnique({
      where: { telegramId },
      include: { driverProfile: true },
    });
    return user?.driverProfile ?? null;
  }

  async getPassengerProfile(telegramId: string) {
    const user = await this.prisma.user.findUnique({
      where: { telegramId },
      include: { passengerProfile: true },
    });
    return user?.passengerProfile ?? null;
  }

  async upsertDriverProfile(telegramId: string, data: DriverProfileData) {
    const user = await this.prisma.user.findUnique({ where: { telegramId } });
    if (!user) throw new Error('User not found');

    await this.prisma.driverProfile.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ...data },
      update: data,
    });

    await this.prisma.user.update({
      where: { telegramId },
      data: { role: 'driver' },
    });

    return this.getDriverProfile(telegramId);
  }

  async upsertPassengerProfile(telegramId: string, data: PassengerProfileData) {
    const user = await this.prisma.user.findUnique({ where: { telegramId } });
    if (!user) throw new Error('User not found');

    await this.prisma.passengerProfile.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ...data },
      update: data,
    });

    return this.getPassengerProfile(telegramId);
  }

  async incrementTripCount(telegramId: string, role: 'driver' | 'passenger') {
    if (role === 'driver') {
      await this.prisma.driverProfile.updateMany({
        where: { user: { telegramId } },
        data: { totalTrips: { increment: 1 } },
      });
    } else {
      await this.prisma.passengerProfile.updateMany({
        where: { user: { telegramId } },
        data: { totalTrips: { increment: 1 } },
      });
    }
  }

  async setUrgentNow(telegramId: string, role: 'driver' | 'passenger', value: boolean) {
    if (role === 'driver') {
      await this.prisma.driverProfile.updateMany({
        where: { user: { telegramId } },
        data: { isUrgentNow: value },
      });
    } else {
      await this.prisma.passengerProfile.updateMany({
        where: { user: { telegramId } },
        data: { isUrgentNow: value },
      });
    }
  }

  async getUserFrequentRoutes(telegramId: string): Promise<string[]> {
    const posts = await this.prisma.taxiPost.findMany({
      where: { userId: telegramId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    const routeCount = new Map<string, number>();
    for (const post of posts) {
      if (post.fromCity && post.toCity) {
        const key = `${post.fromCity}->${post.toCity}`;
        routeCount.set(key, (routeCount.get(key) || 0) + 1);
      }
    }

    return Array.from(routeCount.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([route]) => route);
  }

  formatDriverProfile(profile: any): string {
    if (!profile) return '🚫 Haydovchi profili topilmadi.';

    const lines = [
      '🚖 Haydovchi profili',
      '',
      `🚗 Mashina: ${profile.carModel ?? '—'} ${profile.carColor ?? ''} ${profile.carYear ?? ''}`.trim(),
      profile.carPlate ? `🔢 Davlat raqami: ${profile.carPlate}` : '',
      '',
      '🔧 Qulayliklar:',
      `  ❄️ Konditsioner: ${profile.hasAc ? '✅' : '❌'}`,
      `  🛋️ Komfort: ${profile.hasComfort ? '✅' : '❌'}`,
      `  🧳 Bagaj: ${profile.hasBagaj ? '✅' : '❌'}`,
      `  📦 Tom bagaji: ${profile.hasTomBagaj ? '✅' : '❌'}`,
      `  🌑 Tanirovka: ${profile.hasTinting ? '✅' : '❌'}`,
      '',
      profile.mainRoutes ? `🛤️ Asosiy yo'nalishlar: ${profile.mainRoutes}` : '',
      profile.workingHours ? `⏰ Ish vaqti: ${profile.workingHours}` : '',
      `🎫 Buyurtmalar: ${profile.totalTrips} ta`,
      `👥 O'rinlar: ${profile.maxPassengers} kishi`,
      `📅 Tajriba: ${profile.experience} yil`,
      profile.isUrgentNow ? '🔴 HOZIR YURAYAPTI' : '',
      profile.description ? `📝 ${profile.description}` : '',
    ];

    return lines.filter(Boolean).join('\n');
  }

  formatPassengerProfile(profile: any): string {
    if (!profile) return '🚫 Yo\'lovchi profili topilmadi.';

    const lines = [
      '🧍 Yo\'lovchi profili',
      '',
      profile.preferredCar ? `🚗 Afzal mashina: ${profile.preferredCar}` : '',
      profile.comfortLevel ? `💺 Qulaylik darajasi: ${profile.comfortLevel}` : '',
      '',
      `🧳 Bagaj kerak: ${profile.needsLuggage ? '✅' : '❌'}`,
      `📦 Tom bagaji: ${profile.needsTomBagaj ? '✅' : '❌'}`,
      `❄️ Konditsioner: ${profile.needsAc ? '✅' : '❌'}`,
      `🚬 Chekish: ${profile.isSmokingOk ? 'Ruxsat' : 'Ruxsat emas'}`,
      `🐕 Hayvonlar: ${profile.isPetsOk ? 'Ruxsat' : 'Ruxsat emas'}`,
      `🎵 Musiqa: ${profile.isMusicOk ? 'Ruxsat' : 'Ruxsat emas'}`,
      '',
      profile.mainRoutes ? `🛤️ Asosiy yo'nalishlar: ${profile.mainRoutes}` : '',
      profile.regularTimes ? `⏰ Ko'pincha: ${profile.regularTimes}` : '',
      `🎫 Safari: ${profile.totalTrips} ta`,
      profile.isUrgentNow ? '🔴 HOZIR KETMOQDA' : '',
      profile.description ? `📝 ${profile.description}` : '',
    ];

    return lines.filter(Boolean).join('\n');
  }

  getAllCities(): string[] { return CITIES; }
  getAllCars(): string[] { return CARS; }

  getCityKeyboard(prefix: string, exclude?: string) {
    const cities = exclude ? CITIES.filter(c => c !== exclude) : CITIES;
    const rows: any[][] = [];
    for (let i = 0; i < cities.length; i += 3) {
      rows.push(cities.slice(i, i + 3).map(c =>
        { const { Markup } = require('telegraf'); return Markup.button.callback(c, `${prefix}_${c}`); }
      ));
    }
    return rows;
  }

  getCarKeyboard(prefix: string) {
    const rows: any[][] = [];
    for (let i = 0; i < CARS.length; i += 3) {
      rows.push(CARS.slice(i, i + 3).map(c =>
        { const { Markup } = require('telegraf'); return Markup.button.callback(c, `${prefix}_${c}`); }
      ));
    }
    return rows;
  }
}
