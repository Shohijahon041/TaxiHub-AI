import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';

interface LearningStats {
  totalMessages: number;
  driverCount: number;
  passengerCount: number;
  topDriverWords: { word: string; count: number }[];
  topPassengerWords: { word: string; count: number }[];
  routePatterns: { route: string; driver: number; passenger: number }[];
}

@Injectable()
export class LearningService {
  private readonly logger = new Logger(LearningService.name);
  private patterns: Map<string, { driver: number; passenger: number }> = new Map();
  private lastSyncAt: Date | null = null;
  private readonly SYNC_INTERVAL_MS = 5 * 60 * 1000;

  constructor(private prisma: PrismaService) {
    this.loadPatterns().catch(() => {});
  }

  private async loadPatterns() {
    try {
      const recent = await this.prisma.taxiPost.findMany({
        where: {
          createdAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
        },
        select: { text: true, type: true, fromCity: true, toCity: true },
      });

      for (const post of recent) {
        if (!post.text || !post.type) continue;
        const words = this.extractWords(post.text);
        for (const word of words) {
          const existing = this.patterns.get(word) ?? { driver: 0, passenger: 0 };
          if (post.type === 'driver') existing.driver++;
          else existing.passenger++;
          this.patterns.set(word, existing);
        }

        if (post.fromCity && post.toCity) {
          const routeKey = `route:${post.fromCity.toLowerCase()}_${post.toCity.toLowerCase()}`;
          const existing = this.patterns.get(routeKey) ?? { driver: 0, passenger: 0 };
          if (post.type === 'driver') existing.driver++;
          else existing.passenger++;
          this.patterns.set(routeKey, existing);
        }
      }

      this.lastSyncAt = new Date();
      this.logger.log(`📚 ${this.patterns.size} ta pattern yuklandi (${recent.length} xabardan)`);
    } catch (e) {
      this.logger.warn('Patternlarni yuklashda xato');
    }
  }

  async recordAnalysis(text: string, type: 'driver' | 'passenger', fromCity?: string | null, toCity?: string | null) {
    try {
      const words = this.extractWords(text);
      for (const word of words) {
        const existing = this.patterns.get(word) ?? { driver: 0, passenger: 0 };
        if (type === 'driver') existing.driver++;
        else existing.passenger++;
        this.patterns.set(word, existing);
      }

      if (fromCity && toCity) {
        const routeKey = `route:${fromCity.toLowerCase()}_${toCity.toLowerCase()}`;
        const existing = this.patterns.get(routeKey) ?? { driver: 0, passenger: 0 };
        if (type === 'driver') existing.driver++;
        else existing.passenger++;
        this.patterns.set(routeKey, existing);
      }
    } catch (e) {
      this.logger.warn('Patternni saqlashda xato');
    }
  }

  getLearnedType(text: string): { type: 'driver' | 'passenger'; confidence: number } | null {
    const words = this.extractWords(text);
    let driverScore = 0;
    let passengerScore = 0;
    let total = 0;

    for (const word of words) {
      const pattern = this.patterns.get(word);
      if (pattern) {
        driverScore += pattern.driver;
        passengerScore += pattern.passenger;
        total += pattern.driver + pattern.passenger;
      }
    }

    if (total < 3) return null;

    const driverConf = driverScore / total;
    const passengerConf = passengerScore / total;

    if (driverConf > 0.55) return { type: 'driver', confidence: Math.min(driverConf, 0.95) };
    if (passengerConf > 0.55) return { type: 'passenger', confidence: Math.min(passengerConf, 0.95) };

    return null;
  }

  async getStats(): Promise<LearningStats> {
    if (!this.lastSyncAt || Date.now() - this.lastSyncAt.getTime() > this.SYNC_INTERVAL_MS) {
      await this.loadPatterns();
    }

    const total = await this.prisma.taxiPost.count();
    const drivers = await this.prisma.taxiPost.count({ where: { type: 'driver' } });
    const passengers = await this.prisma.taxiPost.count({ where: { type: 'passenger' } });

    const driverWords: { word: string; count: number }[] = [];
    const passengerWords: { word: string; count: number }[] = [];
    const routePatterns: { route: string; driver: number; passenger: number }[] = [];

    for (const [word, counts] of this.patterns) {
      if (word.startsWith('route:')) {
        const route = word.replace('route:', '');
        routePatterns.push({ route, driver: counts.driver, passenger: counts.passenger });
        continue;
      }
      if (counts.driver > 1) driverWords.push({ word, count: counts.driver });
      if (counts.passenger > 1) passengerWords.push({ word, count: counts.passenger });
    }

    driverWords.sort((a, b) => b.count - a.count);
    passengerWords.sort((a, b) => b.count - a.count);
    routePatterns.sort((a, b) => (b.driver + b.passenger) - (a.driver + a.passenger));

    return {
      totalMessages: total,
      driverCount: drivers,
      passengerCount: passengers,
      topDriverWords: driverWords.slice(0, 15),
      topPassengerWords: passengerWords.slice(0, 15),
      routePatterns: routePatterns.slice(0, 10),
    };
  }

  formatStats(stats: LearningStats): string {
    const lines = [
      `📚 AI O'rganish Tizimi`,
      ``,
      `📊 Umumiy:`,
      `   Jami xabarlar: ${stats.totalMessages}`,
      `   🚕 Haydovchilar: ${stats.driverCount}`,
      `   🧍 Yo'lovchilar: ${stats.passengerCount}`,
      ``,
      `📍 Saqlash joyi: MEMORY (RAM)`,
      `   Patternlar Map ichida saqlanadi`,
      `   Har 5 daqiqada DB dan yangilanadi`,
      `   Har xabar tahlil qilinganda o'rganiladi`,
      ``,
      `🚕 Haydovchi so'zlari:`,
    ];

    for (const w of stats.topDriverWords.slice(0, 10)) {
      lines.push(`  • "${w.word}" — ${w.count}x haydovchi`);
    }

    lines.push(``, `🧍 Yo'lovchi so'zlari:`);
    for (const w of stats.topPassengerWords.slice(0, 10)) {
      lines.push(`  • "${w.word}" — ${w.count}x yo'lovchi`);
    }

    if (stats.routePatterns.length > 0) {
      lines.push(``, `🗺️ Yo'nalish patternlari:`);
      for (const r of stats.routePatterns.slice(0, 5)) {
        lines.push(`  • ${r.route} — 🚕${r.driver} 🧍${r.passenger}`);
      }
    }

    return lines.join('\n');
  }

  private extractWords(text: string): string[] {
    const normalized = text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, '')
      .replace(/\s+/g, ' ')
      .trim();

    const stopWords = new Set([
      'va', 'da', 'dan', 'ga', 'ni', 'ning', 'bilan', 'uchun', 'ham',
      'yo', 'yu', 'yi', 'i', 'o', 'u', 'a', 'e', 'bu', 'shu', 'men',
      'sen', 'biz', 'siz', 'ular', 'bor', 'yoq', 'edi', 'kan', 'mikan',
      'lek', 'har', 'alla', 'hamma', 'hech', 'bir', 'ikkki', 'uch',
      'tort', 'besh', 'olti', 'yetti', 'sakkiz', 'toqqiz', 'on',
      'ta', 'da', 'dan', 'ga', 'ni', 'da', 'chi', 'lik', 'mak',
    ]);

    return normalized.split(' ').filter(w => w.length > 2 && !stopWords.has(w));
  }
}
