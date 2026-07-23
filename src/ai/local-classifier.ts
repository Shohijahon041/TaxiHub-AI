import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { CITIES, resolveSubDestination, REGION_CITIES } from '../common/cities';
import { CARS } from '../common/cars';
import { DRIVER_SIGNALS, PASSENGER_SIGNALS } from '../common/signals';
import { normalizePhone } from '../common/phone.util';

interface WordStats {
  driver: number;
  passenger: number;
  driverPhrases: number;
  passengerPhrases: number;
}

interface CityRouteStats {
  asFrom: number;
  asTo: number;
  driverFrom: number;
  passengerFrom: number;
  driverPickups: number;
  passengerPickups: number;
}

interface CarStats {
  driverMentions: number;
  passengerMentions: number;
}

interface PhrasePattern {
  phrase: string;
  type: 'driver' | 'passenger';
  count: number;
  confidence: number;
}

@Injectable()
export class LocalClassifier {
  private readonly logger = new Logger(LocalClassifier.name);

  private wordStats = new Map<string, WordStats>();
  private cityStats = new Map<string, CityRouteStats>();
  private carStats = new Map<string, CarStats>();
  private phrasePatterns: PhrasePattern[] = [];

  private totalDriverPickups = 0;
  private totalPassengerPickups = 0;

  private totalDriverMessages = 0;
  private totalPassengerMessages = 0;
  private totalMessages = 0;
  private isTrained = false;

  constructor(private prisma: PrismaService) {}

  async train(): Promise<void> {
    this.logger.log('🧠 Local AI training boshlandi...');

    const allPosts = await this.prisma.taxiPost.findMany({
      select: { text: true, type: true, fromCity: true, toCity: true, car: true },
      orderBy: { createdAt: 'desc' },
      take: 5000,
    });

    for (const post of allPosts) {
      if (!post.text || !post.type) continue;
      this.learnFromMessage(post.text, post.type as 'driver' | 'passenger');
    }

    this.buildPhrasePatterns();
    this.isTrained = true;

    this.logger.log(`🧠 Training tugadi: ${this.totalMessages} xabar, ${this.wordStats.size} so'z, ${this.phrasePatterns.length} fraza`);
  }

  learnFromMessage(text: string, type: 'driver' | 'passenger', pickupCities?: string[]): void {
    this.totalMessages++;
    if (type === 'driver') this.totalDriverMessages++;
    else this.totalPassengerMessages++;

    const words = this.extractWords(text);
    const lower = text.toLowerCase();

    for (const word of words) {
      const existing = this.wordStats.get(word) ?? { driver: 0, passenger: 0, driverPhrases: 0, passengerPhrases: 0 };
      if (type === 'driver') existing.driver++;
      else existing.passenger++;
      this.wordStats.set(word, existing);
    }

    for (const city of CITIES) {
      if (lower.includes(city.toLowerCase())) {
        const existing = this.cityStats.get(city) ?? { asFrom: 0, asTo: 0, driverFrom: 0, passengerFrom: 0, driverPickups: 0, passengerPickups: 0 };
        if (type === 'driver') existing.driverFrom++;
        else existing.passengerFrom++;
        this.cityStats.set(city, existing);
      }
    }

    if (pickupCities && pickupCities.length > 0) {
      for (const city of pickupCities) {
        const existing = this.cityStats.get(city) ?? { asFrom: 0, asTo: 0, driverFrom: 0, passengerFrom: 0, driverPickups: 0, passengerPickups: 0 };
        if (type === 'driver') {
          existing.driverPickups++;
          this.totalDriverPickups++;
        } else {
          existing.passengerPickups++;
          this.totalPassengerPickups++;
        }
        this.cityStats.set(city, existing);
      }
    }

    for (const car of CARS) {
      if (lower.includes(car.toLowerCase())) {
        const existing = this.carStats.get(car) ?? { driverMentions: 0, passengerMentions: 0 };
        if (type === 'driver') existing.driverMentions++;
        else existing.passengerMentions++;
        this.carStats.set(car, existing);
      }
    }
  }

  classify(text: string): { type: 'driver' | 'passenger'; confidence: number; method: string } | null {
    if (!this.isTrained || this.totalMessages < 10) return null;

    const lower = text.toLowerCase();
    const words = this.extractWords(text);

    let driverScore = 0;
    let passengerScore = 0;
    let signalMatches = 0;

    for (const signal of DRIVER_SIGNALS) {
      if (lower.includes(signal)) {
        driverScore += 2;
        signalMatches++;
      }
    }
    for (const signal of PASSENGER_SIGNALS) {
      if (lower.includes(signal)) {
        passengerScore += 2;
        signalMatches++;
      }
    }

    for (const word of words) {
      const stats = this.wordStats.get(word);
      if (stats) {
        const total = stats.driver + stats.passenger;
        if (total > 0) {
          driverScore += stats.driver / total;
          passengerScore += stats.passenger / total;
        }
      }
    }

    const hasCar = CARS.some(c => lower.includes(c.toLowerCase()));
    if (hasCar) {
      const carMatch = CARS.find(c => lower.includes(c.toLowerCase()));
      if (carMatch) {
        const carStat = this.carStats.get(carMatch);
        if (carStat) {
          const total = carStat.driverMentions + carStat.passengerMentions;
          if (total > 5) {
            driverScore += (carStat.driverMentions / total) * 1.5;
          }
        }
      }
      const isAskingForCar = PASSENGER_SIGNALS.some(s => lower.includes(s));
      if (!isAskingForCar) driverScore += 1;
    }

    const hasPhone = /\d{9}/.test(text.replace(/\D/g, ''));
    if (hasPhone) driverScore += 0.5;

    const total = driverScore + passengerScore;
    if (total === 0) return null;

    const driverConf = driverScore / total;
    const passengerConf = passengerScore / total;

    const maxConf = Math.max(driverConf, passengerConf);

    if (maxConf < 0.55) return null;

    const type = driverConf > passengerConf ? 'driver' : 'passenger';
    const confidence = Math.min(maxConf, 0.98);

    return {
      type,
      confidence,
      method: signalMatches > 0 ? 'signals+learned' : 'learned',
    };
  }

  classifyWithFullAnalysis(text: string): {
    isTaxiRelated: boolean;
    type: 'driver' | 'passenger' | null;
    confidence: number;
    fromCity: string | null;
    toCity: string | null;
    car: string | null;
    phone: string | null;
    method: string;
    pickupCities?: string[];
  } | null {
    if (!this.isTrained || this.totalMessages < 10) return null;

    const classification = this.classify(text);
    const lower = text.toLowerCase();

    const isTaxiRelated = this.detectTaxiRelated(lower);

    const foundCities: string[] = [];
    for (const city of CITIES) {
      if (lower.includes(city.toLowerCase())) foundCities.push(city);
    }

    let car: string | null = null;
    for (const c of CARS) {
      if (lower.includes(c.toLowerCase())) { car = c; break; }
    }

    const phone = normalizePhone(text);

    // Resolve route using "dan...ga" pattern like parser does
    const { fromCity, toCity, pickupCities } = this.resolveDriverRoute(foundCities, lower);

    const confidence = classification?.confidence ?? (isTaxiRelated ? 0.7 : 0);

    return {
      isTaxiRelated,
      type: classification?.type ?? null,
      confidence,
      fromCity,
      toCity,
      car,
      phone,
      method: classification?.method ?? 'regex',
      pickupCities: pickupCities.length > 0 ? pickupCities : undefined,
    };
  }

  private resolveDriverRoute(foundCities: string[], lower: string): { fromCity: string | null; toCity: string | null; pickupCities: string[] } {
    if (foundCities.length === 0) return { fromCity: null, toCity: null, pickupCities: [] };
    if (foundCities.length === 1) return { fromCity: foundCities[0], toCity: null, pickupCities: [] };

    // Check for arrow syntax
    const arrowIndex = lower.search(/[\-\–\—\→\<<]/);
    if (arrowIndex > 0 && foundCities.length >= 2) {
      const beforeArrow = lower.substring(0, arrowIndex);
      const afterArrow = lower.substring(arrowIndex);
      const fromCities = foundCities.filter(c => beforeArrow.includes(c.toLowerCase()));
      const toCities = foundCities.filter(c => afterArrow.includes(c.toLowerCase()));
      if (fromCities.length > 0 && toCities.length > 0) {
        return {
          fromCity: fromCities[0],
          toCity: toCities[toCities.length - 1],
          pickupCities: fromCities.length > 1 ? fromCities : [],
        };
      }
    }

    // Check for "dan...ga" pattern
    const hasMovement = /\b(yur|ket|bor|ot|tush|chiq)\w*/.test(lower);
    if (hasMovement) {
      const citiesAfterGa: string[] = [];
      const citiesAfterDan: string[] = [];

      for (const city of foundCities) {
        const cityLower = city.toLowerCase().replace(/['']/g, "");
        const idx = lower.indexOf(cityLower);
        if (idx < 0) continue;

        const afterCity = lower.substring(idx + cityLower.length);
        const nextWord = afterCity.trim().split(/\s+/)[0] ?? "";
        if (nextWord === 'ga' || nextWord.startsWith('ga ')) {
          citiesAfterGa.push(city);
        } else {
          citiesAfterDan.push(city);
        }
      }

      if (citiesAfterGa.length > 0) {
        const finalDest = citiesAfterGa[citiesAfterGa.length - 1];
        const pickups = foundCities.filter(c => c !== finalDest);
        return {
          fromCity: pickups[0] ?? foundCities[0],
          toCity: finalDest,
          pickupCities: pickups.length > 1 ? pickups : [],
        };
      }
    }

    // Fallback: last city is destination, others are pickups
    if (foundCities.length >= 3) {
      return {
        fromCity: foundCities[0],
        toCity: foundCities[foundCities.length - 1],
        pickupCities: foundCities.slice(0, -1),
      };
    }

    if (foundCities.length === 2) {
      const resolved = resolveSubDestination(foundCities);
      return {
        fromCity: resolved.fromCity,
        toCity: resolved.toCity,
        pickupCities: [],
      };
    }

    return { fromCity: foundCities[0], toCity: null, pickupCities: [] };
  }

  private detectTaxiRelated(lower: string): boolean {
    let score = 0;

    for (const signal of DRIVER_SIGNALS) {
      if (lower.includes(signal)) score += 0.15;
    }
    for (const signal of PASSENGER_SIGNALS) {
      if (lower.includes(signal)) score += 0.15;
    }

    for (const city of CITIES) {
      if (lower.includes(city.toLowerCase())) { score += 0.2; break; }
    }
    for (const car of CARS) {
      if (lower.includes(car.toLowerCase())) { score += 0.15; break; }
    }

    if (/\d{9}/.test(lower.replace(/\D/g, ''))) score += 0.2;

    return score >= 0.3;
  }

  private buildPhrasePatterns(): void {
    const phrases = new Map<string, { driver: number; passenger: number }>();

    const allPosts = Array.from(this.wordStats.entries());
    for (const [word, stats] of allPosts) {
      if (stats.driver + stats.passenger < 3) continue;
      const total = stats.driver + stats.passenger;
      if (stats.driver / total > 0.8) {
        phrases.set(word, { driver: stats.driver, passenger: 0 });
      } else if (stats.passenger / total > 0.8) {
        phrases.set(word, { driver: 0, passenger: stats.passenger });
      }
    }

    this.phrasePatterns = Array.from(phrases.entries()).map(([phrase, stats]) => ({
      phrase,
      type: stats.driver > stats.passenger ? 'driver' as const : 'passenger' as const,
      count: Math.max(stats.driver, stats.passenger),
      confidence: Math.max(stats.driver, stats.passenger) / (stats.driver + stats.passenger),
    }));

    this.phrasePatterns.sort((a, b) => b.count - a.count);
    this.phrasePatterns = this.phrasePatterns.slice(0, 200);
  }

  getStats(): {
    trained: boolean;
    totalMessages: number;
    driverMessages: number;
    passengerMessages: number;
    wordCount: number;
    cityCount: number;
    carCount: number;
    phraseCount: number;
    topDriverWords: { word: string; count: number }[];
    topPassengerWords: { word: string; count: number }[];
    topCities: { city: string; total: number }[];
  } {
    const driverWords = Array.from(this.wordStats.entries())
      .filter(([_, s]) => s.driver > 1)
      .map(([word, s]) => ({ word, count: s.driver }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 15);

    const passengerWords = Array.from(this.wordStats.entries())
      .filter(([_, s]) => s.passenger > 1)
      .map(([word, s]) => ({ word, count: s.passenger }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 15);

    const topCities = Array.from(this.cityStats.entries())
      .map(([city, s]) => ({ city, total: s.driverFrom + s.passengerFrom }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 10);

    return {
      trained: this.isTrained,
      totalMessages: this.totalMessages,
      driverMessages: this.totalDriverMessages,
      passengerMessages: this.totalPassengerMessages,
      wordCount: this.wordStats.size,
      cityCount: this.cityStats.size,
      carCount: this.carStats.size,
      phraseCount: this.phrasePatterns.length,
      topDriverWords: driverWords,
      topPassengerWords: passengerWords,
      topCities,
    };
  }

  formatStats(): string {
    const s = this.getStats();
    const lines = [
      `🧠 Local AI Tizimi`,
      ``,
      `📊 Training: ${s.trained ? '✅ Tayyor' : '❌ Tayyorlanmagan'}`,
      `📝 Jami xabarlar: ${s.totalMessages}`,
      `   🚕 Haydovchilar: ${s.driverMessages}`,
      `   🧍 Yo'lovchilar: ${s.passengerMessages}`,
      ``,
      `📦 Ma'lumotlar:`,
      `   So'zlar: ${s.wordCount}`,
      `   Shaharlar: ${s.cityCount}`,
      `   Mashinalar: ${s.carCount}`,
      `   Frazalar: ${s.phraseCount}`,
    ];

    if (s.topDriverWords.length > 0) {
      lines.push(``, `🚕 Haydovchi so'zlari:`);
      for (const w of s.topDriverWords.slice(0, 8)) {
        lines.push(`  • "${w.word}" — ${w.count}x`);
      }
    }

    if (s.topPassengerWords.length > 0) {
      lines.push(``, `🧍 Yo'lovchi so'zlari:`);
      for (const w of s.topPassengerWords.slice(0, 8)) {
        lines.push(`  • "${w.word}" — ${w.count}x`);
      }
    }

    if (s.topCities.length > 0) {
      lines.push(``, `📍 Eng ko'p shaharlar:`);
      for (const c of s.topCities.slice(0, 5)) {
        lines.push(`  • ${c.city} — ${c.total}x`);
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
      'ta', 'chi', 'lik', 'mak', 'kerak', 'bormi', 'borami',
    ]);

    return normalized.split(' ').filter(w => w.length > 2 && !stopWords.has(w));
  }
}
