import { Injectable } from '@nestjs/common';

export interface DriverStatus {
  telegramId: string;
  isOnline: boolean;
  lastSeen: Date;
  currentCity?: string;
  availableSeats?: number;
}

@Injectable()
export class DriverService {
  private driverStatuses = new Map<string, DriverStatus>();

  setOnline(telegramId: string, city?: string, seats?: number) {
    this.driverStatuses.set(telegramId, {
      telegramId,
      isOnline: true,
      lastSeen: new Date(),
      currentCity: city,
      availableSeats: seats,
    });
  }

  setOffline(telegramId: string) {
    const status = this.driverStatuses.get(telegramId);
    if (status) {
      status.isOnline = false;
      status.lastSeen = new Date();
    }
  }

  getStatus(telegramId: string): DriverStatus | null {
    return this.driverStatuses.get(telegramId) ?? null;
  }

  isOnline(telegramId: string): boolean {
    return this.driverStatuses.get(telegramId)?.isOnline ?? false;
  }

  getOnlineDrivers(city?: string): DriverStatus[] {
    const drivers = Array.from(this.driverStatuses.values()).filter(
      (d) => d.isOnline,
    );

    if (city) {
      return drivers.filter(
        (d) => d.currentCity?.toLowerCase() === city.toLowerCase(),
      );
    }

    return drivers;
  }

  getOnlineCount(): number {
    return Array.from(this.driverStatuses.values()).filter(
      (d) => d.isOnline,
    ).length;
  }

  updateLocation(telegramId: string, city: string) {
    const status = this.driverStatuses.get(telegramId);
    if (status) {
      status.currentCity = city;
      status.lastSeen = new Date();
    }
  }

  updateSeats(telegramId: string, seats: number) {
    const status = this.driverStatuses.get(telegramId);
    if (status) {
      status.availableSeats = seats;
    }
  }

  formatOnlineStatus(city?: string): string {
    const drivers = this.getOnlineDrivers(city);
    const count = drivers.length;

    if (count === 0) {
      return `🟢 Hozircha onlayn haydovchilar yo'q${city ? ` (${city})` : ''}.`;
    }

    const lines = [
      `🟢 Onlayn haydovchilar: ${count}`,
      '',
    ];

    drivers.slice(0, 10).forEach((d, i) => {
      const seats = d.availableSeats ? `${d.availableSeats} joy` : '';
      const city = d.currentCity ?? 'Noma\'lum';
      lines.push(`${i + 1}. ${city} ${seats}`);
    });

    if (drivers.length > 10) {
      lines.push(`... va yana ${drivers.length - 10} ta`);
    }

    return lines.join('\n');
  }
}
