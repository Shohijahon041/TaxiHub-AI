import { Injectable, Logger } from '@nestjs/common';
import { LocationService } from '../location/location.service';
import { PrismaService } from '../database/prisma.service';
import { AiService } from '../ai/ai.service';

export interface PriceEstimate {
  fromCity: string;
  toCity: string;
  distanceKm: number;
  estimatedPrice: number;
  currency: string;
  priceRange: { min: number; max: number };
  marketAverage: number | null;
  recommendation: string;
  aiPrice?: number | null;
  aiConfidence?: number;
}

@Injectable()
export class PriceService {
  private readonly logger = new Logger(PriceService.name);
  private readonly BASE_PRICE_PER_KM = 1500;
  private readonly MIN_PRICE = 20000;
  private readonly CURRENCY = 'UZS';

  constructor(
    private locationService: LocationService,
    private prisma: PrismaService,
    private aiService: AiService,
  ) {}

  async estimatePrice(fromCity: string, toCity: string): Promise<PriceEstimate | null> {
    const distance = this.locationService.getDistance(fromCity, toCity);
    if (distance === null) return null;

    const basePrice = distance * this.BASE_PRICE_PER_KM;
    const estimatedPrice = Math.max(basePrice, this.MIN_PRICE);

    const marketAverage = await this.getMarketAverage(fromCity, toCity);

    let aiPrice: number | null = null;
    let aiConfidence: number | undefined;
    try {
      const aiResult = await this.aiService.estimatePriceWithAi(fromCity, toCity, distance);
      if (aiResult) {
        aiPrice = aiResult.price;
        aiConfidence = aiResult.confidence;
      }
    } catch (e) {
      this.logger.warn('AI narx bashorati xatosi');
    }

    let finalPrice: number;
    const prices: number[] = [estimatedPrice];
    if (marketAverage) prices.push(marketAverage);
    if (aiPrice && aiConfidence && aiConfidence > 0.5) prices.push(aiPrice);

    if (prices.length === 1) {
      finalPrice = estimatedPrice;
    } else {
      const weights = prices.map((_, i) => i === prices.length - 1 && aiPrice ? 1.5 : 1);
      const totalWeight = weights.reduce((a, b) => a + b, 0);
      finalPrice = Math.round(
        prices.reduce((sum, p, i) => sum + p * weights[i], 0) / totalWeight / 1000
      ) * 1000;
    }

    const priceRange = {
      min: Math.round(finalPrice * 0.8 / 1000) * 1000,
      max: Math.round(finalPrice * 1.2 / 1000) * 1000,
    };

    const recommendation = this.generateRecommendation(distance, finalPrice, marketAverage, aiPrice);

    return {
      fromCity,
      toCity,
      distanceKm: Math.round(distance),
      estimatedPrice: finalPrice,
      currency: this.CURRENCY,
      priceRange,
      marketAverage: marketAverage ? Math.round(marketAverage / 1000) * 1000 : null,
      recommendation,
      aiPrice: aiPrice ? Math.round(aiPrice / 1000) * 1000 : null,
      aiConfidence,
    };
  }

  private async getMarketAverage(fromCity: string, toCity: string): Promise<number | null> {
    const posts = await this.prisma.taxiPost.findMany({
      where: {
        fromCity,
        toCity,
        price: { not: null },
      },
      select: { price: true },
      take: 50,
    });

    if (posts.length === 0) return null;

    const total = posts.reduce((sum, p) => sum + (p.price ?? 0), 0);
    return total / posts.length;
  }

  private generateRecommendation(distanceKm: number, price: number, marketAvg: number | null, aiPrice: number | null): string {
    const parts: string[] = [];

    if (marketAvg) {
      const diff = ((price - marketAvg) / marketAvg) * 100;
      if (diff > 20) {
        parts.push(`⚠️ Narx bozor o'rtachasidan ${Math.round(diff)}% yuqori.`);
      } else if (diff < -20) {
        parts.push(`💡 Narx bozor o'rtachasidan ${Math.round(Math.abs(diff))}% past. Tezroq topilishi mumkin.`);
      } else {
        parts.push(`✅ Narx bozor narxiga mos.`);
      }
    } else {
      parts.push(`📊 Bozor narxi ma'lumotlari yetarli emas.`);
    }

    if (aiPrice) {
      parts.push(`🤖 AI bashorati: ${this.formatPrice(aiPrice)}`);
    }

    return parts.join(' ');
  }

  formatPrice(price: number): string {
    return new Intl.NumberFormat('uz-UZ').format(price) + ' ' + this.CURRENCY;
  }

  async formatEstimate(estimate: PriceEstimate): Promise<string> {
    const lines = [
      `💰 Narx hisobi:`,
      '',
      `🛣️ ${estimate.fromCity} → ${estimate.toCity}`,
      `📏 Masofa: ${estimate.distanceKm} km`,
      '',
      `💵 Taxminiy narx: ${this.formatPrice(estimate.estimatedPrice)}`,
      `📊 Narx oralig'i: ${this.formatPrice(estimate.priceRange.min)} - ${this.formatPrice(estimate.priceRange.max)}`,
    ];

    if (estimate.marketAverage) {
      lines.push(`📈 Bozor o'rtachasi: ${this.formatPrice(estimate.marketAverage)}`);
    }

    if (estimate.aiPrice) {
      const conf = estimate.aiConfidence ? ` (${Math.round(estimate.aiConfidence * 100)}%)` : '';
      lines.push(`🤖 AI narxi: ${this.formatPrice(estimate.aiPrice)}${conf}`);
    }

    lines.push('');
    lines.push(estimate.recommendation);

    return lines.join('\n');
  }
}
