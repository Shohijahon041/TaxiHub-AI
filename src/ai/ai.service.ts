import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CITIES } from '../common/cities';
import { CARS } from '../common/cars';
import { normalizeText, parseTime, TimeInfo } from '../common/text.util';
import { DRIVER_SIGNALS, PASSENGER_SIGNALS, CAR_KEYWORDS } from '../common/signals';

export interface AiAnalysis {
  isTaxiRelated: boolean;
  confidence: number;
  type: 'driver' | 'passenger' | null;
  fromCity: string | null;
  toCity: string | null;
  car: string | null;
  phone: string | null;
  seats: number | null;
  price: number | null;
  keywords: string[];
  sentiment: 'positive' | 'neutral' | 'negative';
  entities: Record<string, string>;
  aiRaw?: string;
  provider?: string;
  suggestedAction?: string | null;
  time?: TimeInfo | null;
}

interface AiProvider {
  name: string;
  available: boolean;
  call: (prompt: string) => Promise<string>;
}

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private providers: AiProvider[] = [];
  private activeProvider: string | null = null;

  private cityList = CITIES.join(', ');
  private carList = CARS.join(', ');

  constructor(private config: ConfigService) {
    this.initProviders();
  }

  private initProviders() {
    const groqKey = this.config.get<string>('GROQ_API_KEY');
    const openrouterKey = this.config.get<string>('OPENROUTER_API_KEY');
    const geminiKey = this.config.get<string>('GEMINI_API_KEY');

    if (groqKey) {
      this.providers.push({
        name: 'Groq-Llama',
        available: true,
        call: async (prompt) => this.callOpenAICompatible(
          'https://api.groq.com/openai/v1',
          groqKey,
          'llama-3.3-70b-versatile',
          prompt,
        ),
      });
    }

    if (geminiKey) {
      this.providers.push({
        name: 'Gemini-Flash',
        available: true,
        call: async (prompt) => this.callGemini(geminiKey, prompt),
      });
    }

    if (openrouterKey) {
      this.providers.push({
        name: 'OpenRouter-Gemma4Mini',
        available: true,
        call: async (prompt) => this.callOpenAICompatible(
          'https://openrouter.ai/api/v1',
          openrouterKey,
          'google/gemma-4-26b-a4b-it:free',
          prompt,
        ),
      });

      this.providers.push({
        name: 'OpenRouter-NorthMiniCode',
        available: true,
        call: async (prompt) => this.callOpenAICompatible(
          'https://openrouter.ai/api/v1',
          openrouterKey,
          'cohere/north-mini-code:free',
          prompt,
        ),
      });

      this.providers.push({
        name: 'OpenRouter-GPT-OSS',
        available: true,
        call: async (prompt) => this.callOpenAICompatible(
          'https://openrouter.ai/api/v1',
          openrouterKey,
          'openai/gpt-oss-20b:free',
          prompt,
        ),
      });
    }

    if (this.providers.length > 0) {
      this.logger.log(`🤖 AI Providerlar tayyor: ${this.providers.map(p => p.name).join(', ')}`);
    } else {
      this.logger.warn('⚠️ Hech qanday AI API kalit topilmadi. Regex-based tahlil ishlatiladi.');
    }
  }

  async analyzeTaxiMessage(text: string): Promise<AiAnalysis> {
    const normalized = normalizeText(text);
    const timeInfo = parseTime(text);

    for (const provider of this.providers) {
      if (!provider.available) continue;
      try {
        const prompt = this.buildPrompt(normalized);
        const raw = await provider.call(prompt);
        const result = this.parseAiResponse(normalized, raw, provider.name);
        result.suggestedAction = this.generateSuggestion(result);
        result.time = timeInfo;
        this.activeProvider = provider.name;
        return result;
      } catch (error: any) {
        this.logger.warn(`${provider.name} xatosi: ${error.message}`);
        if (error.message.includes('429') || error.message.includes('rate limit')) {
          this.logger.log(`${provider.name}: rate limited, keyingi marta qayta uriniladi`);
        } else if (error.message.includes('404') || error.message.includes('not found')) {
          provider.available = false;
          this.logger.log(`${provider.name}: doimiy o'chirildi (404)`);
        } else {
          this.logger.log(`${provider.name}: vaqtincha xato, keyingi marta qayta uriniladi`);
        }
      }
    }

    this.logger.log('Regex-based tahlil ishlatiladi');
    const result = this.analyzeWithRegex(normalized);
    result.provider = 'regex';
    result.suggestedAction = this.generateSuggestion(result);
    result.time = timeInfo;
    return result;
  }

  async estimatePriceWithAi(fromCity: string, toCity: string, distance: number): Promise<{ price: number; confidence: number } | null> {
    for (const provider of this.providers) {
      if (!provider.available) continue;
      try {
        const prompt = `Uzbekistan taxi price: ${fromCity}→${toCity} ~${distance}km. Base: 1500 UZS/km. JSON: {"price":N,"confidence":0-1}`;
        const raw = await provider.call(prompt);
        const jsonMatch = raw.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          if (parsed.price && typeof parsed.price === 'number') {
            return { price: parsed.price, confidence: parsed.confidence ?? 0.7 };
          }
        }
      } catch {
        provider.available = false;
      }
    }
    return null;
  }

  quickCheck(text: string): boolean {
    const lower = text.toLowerCase();
    const result = this.quickTaxiCheck(lower);
    return result.isTaxiRelated;
  }

  private generateSuggestion(analysis: AiAnalysis): string | null {
    if (!analysis.isTaxiRelated || analysis.confidence < 0.3) return null;

    const timeStr = analysis.time?.raw ? ` ⏰ ${analysis.time.raw}` : '';

    if (analysis.type === 'driver') {
      if (analysis.fromCity && analysis.toCity) {
        return `🚕 Haydovchi: ${analysis.fromCity} → ${analysis.toCity}${timeStr}\n📞 ${analysis.phone ?? 'telefon ko\'rsatilmagan'}`;
      }
      return '🚕 Haydovchi e\'loni aniqlandi.';
    }

    if (analysis.type === 'passenger') {
      if (analysis.fromCity && analysis.toCity) {
        return `🧍 Yo'lovchi: ${analysis.fromCity} → ${analysis.toCity}${timeStr}\n📞 ${analysis.phone ?? 'telefon ko\'rsatilmagan'}`;
      }
      return '🧍 Yo\'lovchi e\'loni aniqlandi.';
    }

    return null;
  }

  // ─── OpenAI-compatible API (OpenAI, DeepSeek, OpenRouter) ────────────
  private async callOpenAICompatible(
    baseUrl: string,
    apiKey: string,
    model: string,
    prompt: string,
  ): Promise<string> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    try {
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          messages: [
            {
              role: 'system',
              content: 'Output ONLY a single raw JSON object. No markdown. No code blocks. No thinking. Just the JSON.',
            },
            { role: 'user', content: prompt },
          ],
          temperature: 0.1,
          max_tokens: 500,
        }),
      });

      if (!response.ok) {
        const err = await response.text();
        throw new Error(`API xatosi ${response.status}: ${err}`);
      }

      const data = await response.json();
      let content = data.choices?.[0]?.message?.content ?? '';
      if (!content) content = data.choices?.[0]?.message?.reasoning ?? '';
      if (!content) {
        throw new Error('API javobida matn topilmadi');
      }
      return content;
    } finally {
      clearTimeout(timeout);
    }
  }

  // ─── Google Gemini API ───────────────────────────────────────────────
  private async callGemini(apiKey: string, prompt: string): Promise<string> {
    const model = 'gemini-2.0-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: 'Output ONLY a single raw JSON object. No markdown. No code blocks. No thinking. Just the JSON.' }],
        },
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 500,
        },
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`Gemini xatosi ${response.status}: ${err}`);
    }

    const data = await response.json();
    const content = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    if (!content) throw new Error('Gemini javobida matn topilmadi');
    return content;
  }

  // ─── Anthropic Claude API ────────────────────────────────────────────
  private async callClaude(apiKey: string, prompt: string): Promise<string> {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-3-haiku-20240307',
        max_tokens: 200,
        messages: [
          { role: 'user', content: prompt },
        ],
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`Claude xatosi ${response.status}: ${err}`);
    }

    const data = await response.json();
    const content = data.content?.[0]?.text ?? '';
    if (!content) throw new Error('Claude javobida matn topilmadi');
    return content;
  }

  // ─── Prompt yasash ───────────────────────────────────────────────────
  private buildPrompt(text: string): string {
    return `Analyze Uzbek taxi message. Return JSON only.

Cities: ${this.cityList}
Cars: ${this.carList}

Message: "${text}"

DRIVER signals (type="driver"):
- Car model: Cobalt, Nexia, Gentra, Matiz, Lacetti, Spark, Damas, etc.
- "yuramiz/yuraman/boramiz/ketamiz" (we go)
- "olib ketaman/boraman" (I'll take)
- "joy bor/o'rin bor/bo'sh joy" (seats available)
- "taksi/taxi/safe"
- "haydovchi/mashinada/mashina bilan"
- Phone + city route + car = DRIVER

PASSENGER signals (type="passenger"):
- "ketishim kerak/borishim kerak" (I need to go)
- "ketmoqchiman/bormoqchiman" (I want to go)
- "mashina kerak/taksi kerak" (need car/taxi)
- "yo'lovchi/passajir"
- "yol kira/narx/qancha" (asking price)
- "qancha turadi/necha so'm" (how much)
- "joy bormi/chipta bormi" (is there seat/ticket)

Phone: 9 digits only (no +998)

JSON:
{"t":"taxiRelated","c":0-1,"type":"driver|passenger|null","from":"city","to":"city","car":"name","phone":"9XXX","seats":N,"price":N}`;
  }

  // ─── AI javobini parse qilish ────────────────────────────────────────
  private parseAiResponse(originalText: string, raw: string, provider: string): AiAnalysis {
    let cleaned = raw
      .replace(/```json\s*/gi, '')
      .replace(/```\s*/g, '')
      .replace(/<json>/gi, '')
      .replace(/<\/json>/gi, '')
      .replace(/\\"/g, '"')
      .replace(/\\n/g, ' ')
      .trim();

    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
      throw new Error(`${provider}: JSON topilmadi. Raw: ${raw.substring(0, 200)}`);
    }
    cleaned = cleaned.substring(firstBrace, lastBrace + 1);

    let parsed: any;
    try {
      parsed = JSON.parse(cleaned);
    } catch (e) {
      const fixed = cleaned
        .replace(/,\s*}/g, '}')
        .replace(/,\s*]/g, ']')
        .replace(/'/g, '"');
      try {
        parsed = JSON.parse(fixed);
      } catch {
        throw new Error(`${provider}: JSON parse xatosi. Raw: ${raw.substring(0, 200)}`);
      }
    }

    const quickCheck = this.quickTaxiCheck(originalText.toLowerCase());
    const finalConfidence = Math.max(parsed.confidence ?? parsed.c ?? 0.5, quickCheck.confidence);

    const fromCity = this.validateCity(parsed.fromCity ?? parsed.from, originalText);
    const toCity = this.validateCity(parsed.toCity ?? parsed.to, originalText);
    const car = this.validateCar(parsed.car, originalText);
    const phone = this.normalizePhone(parsed.phone, originalText);

    return {
      isTaxiRelated: parsed.isTaxiRelated ?? parsed.t ?? false,
      confidence: finalConfidence,
      type: parsed.type ?? null,
      fromCity,
      toCity,
      car,
      phone,
      seats: parsed.seats ?? null,
      price: parsed.price ?? null,
      keywords: parsed.keywords ?? [],
      sentiment: parsed.sentiment ?? 'neutral',
      entities: {
        ...(car ? { car } : {}),
        ...(phone ? { phone } : {}),
        ...(fromCity ? { fromCity } : {}),
        ...(toCity ? { toCity } : {}),
      },
      aiRaw: raw,
      provider,
    };
  }

  private validateCity(aiCity: string | null, originalText: string): string | null {
    if (!aiCity) return null;

    const exactMatch = CITIES.find(c => c.toLowerCase() === aiCity.toLowerCase());
    if (exactMatch) return exactMatch;

    const partialMatch = CITIES.find(c =>
      c.toLowerCase().includes(aiCity.toLowerCase()) ||
      aiCity.toLowerCase().includes(c.toLowerCase())
    );
    if (partialMatch) return partialMatch;

    const textLower = originalText.toLowerCase();
    for (const city of CITIES) {
      if (textLower.includes(city.toLowerCase())) return city;
    }

    return null;
  }

  private validateCar(aiCar: string | null, originalText: string): string | null {
    if (!aiCar) return null;

    const exactMatch = CARS.find(c => c.toLowerCase() === aiCar.toLowerCase());
    if (exactMatch) return exactMatch;

    const partialMatch = CARS.find(c =>
      c.toLowerCase().includes(aiCar.toLowerCase()) ||
      aiCar.toLowerCase().includes(c.toLowerCase())
    );
    if (partialMatch) return partialMatch;

    const textLower = originalText.toLowerCase();
    for (const car of CARS) {
      if (textLower.includes(car.toLowerCase())) return car;
    }

    return null;
  }

  private normalizePhone(aiPhone: string | null, originalText: string): string | null {
    if (aiPhone && /^\d{9}$/.test(aiPhone) && aiPhone.startsWith('9')) return aiPhone;
    if (aiPhone && /^998\d{9}$/.test(aiPhone)) return aiPhone.substring(3);

    const phonePattern = /(?:\+?998)?[\s\-]?\(?\d{2}\)?[\s\-]?\d{3}[\s\-]?\d{2}[\s\-]?\d{2}/;
    const match = originalText.match(phonePattern);
    if (match) {
      const digits = match[0].replace(/\D/g, '');
      if (digits.length === 9 && digits.startsWith('9')) return digits;
      if (digits.length === 12 && digits.startsWith('998')) return digits.substring(3);
    }

    const allDigits = originalText.replace(/\D/g, '');
    if (allDigits.length === 9 && allDigits.startsWith('9')) return allDigits;
    if (allDigits.length === 12 && allDigits.startsWith('998')) return allDigits.substring(3);

    return null;
  }

  // ─── Regex-based tahlil (fallback) ───────────────────────────────────
  private analyzeWithRegex(text: string): AiAnalysis {
    const lowerText = text.toLowerCase();
    const quickCheck = this.quickTaxiCheck(lowerText);

    if (!quickCheck.isTaxiRelated) {
      return {
        isTaxiRelated: false,
        confidence: quickCheck.confidence,
        type: null,
        fromCity: null,
        toCity: null,
        car: null,
        phone: null,
        seats: null,
        price: null,
        keywords: [],
        sentiment: 'neutral',
        entities: {},
      };
    }

    const extracted = this.extractEntities(text, lowerText);
    const sentiment = this.analyzeSentiment(lowerText);
    const keywords = this.extractKeywords(text, lowerText);

    return {
      isTaxiRelated: true,
      confidence: Math.min(quickCheck.confidence + 0.1, 1),
      ...extracted,
      keywords,
      sentiment,
      entities: {
        ...(extracted.car ? { car: extracted.car } : {}),
        ...(extracted.phone ? { phone: extracted.phone } : {}),
        ...(extracted.fromCity ? { fromCity: extracted.fromCity } : {}),
        ...(extracted.toCity ? { toCity: extracted.toCity } : {}),
        ...(extracted.seats ? { seats: String(extracted.seats) } : {}),
        ...(extracted.price ? { price: String(extracted.price) } : {}),
      },
    };
  }

  private quickTaxiCheck(text: string): { isTaxiRelated: boolean; confidence: number } {
    let score = 0;

    const taxiKeywords = [
      ...DRIVER_SIGNALS.slice(0, 30),
      ...PASSENGER_SIGNALS.slice(0, 30),
      'taksi', 'taxi', 'safe', 'mashina', 'yo\'l',
      'shaharlararo', 'qatnov', 'manzil',
    ];

    for (const keyword of taxiKeywords) {
      if (text.includes(keyword)) {
        score += 0.12;
      }
    }

    const phonePattern = /[\+]?998[\s\-]?\(?\d{2}\)?[\s\-]?\d{3}[\s\-]?\d{2}[\s\-]?\d{2}/;
    if (phonePattern.test(text)) {
      score += 0.2;
    }

    for (const city of CITIES) {
      if (text.includes(city.toLowerCase())) {
        score += 0.15;
        break;
      }
    }

    for (const car of CARS) {
      if (text.includes(car.toLowerCase())) {
        score += 0.1;
        break;
      }
    }

    const arrowPattern = /[\-\–\—\→\<<]/;
    if (arrowPattern.test(text)) {
      score += 0.1;
    }

    return {
      isTaxiRelated: score >= 0.3,
      confidence: Math.min(score, 1),
    };
  }

  private extractEntities(text: string, lowerText: string) {
    const type = this.detectDriverPassenger(text, lowerText);

    const foundCities: string[] = [];
    for (const city of CITIES) {
      const normalizedCity = city.toLowerCase().replace(/['']/g, '');
      const normalizedText = lowerText.replace(/['']/g, '');
      if (normalizedText.includes(normalizedCity)) {
        foundCities.push(city);
      }
    }

    const arrowIndex = text.search(/[\-\–\—\→\<<]/);
    let fromCity: string | null = null;
    let toCity: string | null = null;

    if (foundCities.length >= 2) {
      if (arrowIndex > 0) {
        const beforeArrow = text.substring(0, arrowIndex).toLowerCase();
        const afterArrow = text.substring(arrowIndex).toLowerCase();
        fromCity = foundCities.find(c => beforeArrow.includes(c.toLowerCase())) ?? foundCities[0];
        toCity = foundCities.find(c => afterArrow.includes(c.toLowerCase())) ?? foundCities[1];
      } else {
        fromCity = foundCities[0];
        toCity = foundCities[1];
      }
    } else if (foundCities.length === 1) {
      fromCity = foundCities[0];
    }

    let car: string | null = null;
    for (const c of CARS) {
      if (lowerText.includes(c.toLowerCase())) {
        car = c;
        break;
      }
    }

    const phoneDigits = text.replace(/\D/g, '');
    let phone: string | null = null;
    if (phoneDigits.length === 9 && phoneDigits.startsWith('9')) {
      phone = phoneDigits;
    } else if (phoneDigits.length === 12 && phoneDigits.startsWith('998')) {
      phone = phoneDigits.substring(3);
    }

    let seats: number | null = null;
    const seatsMatch = text.match(/(\d+)\s*(ta|joy|o'rin)/i);
    if (seatsMatch) seats = Number(seatsMatch[1]);

    let price: number | null = null;
    const priceMatch = text.match(/(\d[\d\s]*)\s*(so'm|ming|k\b|UZS|\$)/i);
    if (priceMatch) price = Number(priceMatch[1].replace(/\s/g, ''));

    return { type, fromCity, toCity, car, phone, seats, price };
  }

  private detectDriverPassenger(text: string, lowerText: string): 'driver' | 'passenger' {
    const normalizedNoAccent = lowerText.replace(/['`']/g, "'");

    const hasCar = CAR_KEYWORDS.some(c => lowerText.includes(c.toLowerCase()));
    if (hasCar) {
      const isAskingForCar = PASSENGER_SIGNALS.some(s => normalizedNoAccent.includes(s));
      if (!isAskingForCar) return 'driver';
    }

    for (const signal of PASSENGER_SIGNALS) {
      if (normalizedNoAccent.includes(signal)) return 'passenger';
    }

    for (const signal of DRIVER_SIGNALS) {
      if (normalizedNoAccent.includes(signal)) return 'driver';
    }

    if ((lowerText.includes('dan') || lowerText.includes('ga')) &&
        (lowerText.includes('yur') || lowerText.includes('ket') || lowerText.includes('bor'))) {
      return 'driver';
    }

    return 'passenger';
  }

  private extractKeywords(text: string, lowerText: string): string[] {
    const keywords: Set<string> = new Set();

    for (const city of CITIES) {
      if (lowerText.includes(city.toLowerCase())) {
        keywords.add(city);
      }
    }

    for (const car of CARS) {
      if (lowerText.includes(car.toLowerCase())) {
        keywords.add(car);
      }
    }

    const importantWords = ['taksi', 'taxi', 'haydovchi', 'yo\'lovchi', 'mashina', 'ketaman', 'boraman', 'joy', 'narx', 'pul', 'telefon', 'raqam'];
    for (const word of importantWords) {
      if (lowerText.includes(word)) {
        keywords.add(word);
      }
    }

    return Array.from(keywords);
  }

  private analyzeSentiment(text: string): 'positive' | 'neutral' | 'negative' {
    const positiveWords = ['yaxshi', 'zo\'r', 'a\'lo', 'tez', 'qulay', 'arzon', 'chiroyli', 'yangi', 'clean'];
    const negativeWords = ['yomon', 'sekin', 'qimmat', 'buzilgan', 'eski', 'xavfli'];

    let positive = 0;
    let negative = 0;

    for (const w of positiveWords) {
      if (text.includes(w)) positive++;
    }
    for (const w of negativeWords) {
      if (text.includes(w)) negative++;
    }

    if (positive > negative) return 'positive';
    if (negative > positive) return 'negative';
    return 'neutral';
  }

  async isTaxiRelated(text: string): Promise<{ isTaxi: boolean; confidence: number }> {
    for (const provider of this.providers) {
      if (!provider.available) continue;
      try {
        const prompt = `Bu taksi xabarmi? Faqat JSON: {"isTaxi":boolean,"confidence":number}\n\nXabar: "${text}"`;
        const raw = await provider.call(prompt);
        const jsonMatch = raw.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          return { isTaxi: parsed.isTaxi ?? false, confidence: parsed.confidence ?? 0.5 };
        }
      } catch {
        provider.available = false;
      }
    }
    const result = this.quickTaxiCheck(text.toLowerCase());
    return { isTaxi: result.isTaxiRelated, confidence: result.confidence };
  }

  async generateSmartReply(analysis: AiAnalysis): Promise<string | null> {
    if (!analysis.isTaxiRelated || analysis.confidence < 0.4) return null;

    const parts: string[] = [];

    if (analysis.type === 'driver') {
      parts.push('🚕 Haydovchi e\'loni aniqlandi:');
      if (analysis.fromCity && analysis.toCity) {
        parts.push(`📍 ${analysis.fromCity} → ${analysis.toCity}`);
      }
      if (analysis.car) parts.push(`🚗 ${analysis.car}`);
      if (analysis.seats) parts.push(`💺 ${analysis.seats} ta joy`);
      if (analysis.time?.raw) parts.push(`⏰ ${analysis.time.raw}`);
      if (analysis.phone) parts.push(`📞 ${analysis.phone}`);
      if (analysis.price) parts.push(`💰 ${analysis.price} so'm`);
    } else {
      parts.push('🧍 Yo\'lovchi e\'loni aniqlandi:');
      if (analysis.fromCity && analysis.toCity) {
        parts.push(`📍 ${analysis.fromCity} → ${analysis.toCity}`);
      }
      if (analysis.time?.raw) parts.push(`⏰ ${analysis.time.raw}`);
      if (analysis.phone) parts.push(`📞 ${analysis.phone}`);
      if (analysis.seats) parts.push(`👥 ${analysis.seats} ta kerak`);
    }

    if (analysis.provider) {
      parts.push(`🤖 AI: ${analysis.provider}`);
    }

    if (parts.length <= 1) return null;

    return parts.join('\n');
  }

  getProviderStatus(): string[] {
    return this.providers.map(p => `${p.name}: ${p.available ? '✅' : '❌'}`);
  }
}
