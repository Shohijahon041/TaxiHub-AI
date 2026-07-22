import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface SmsMessage {
  to: string;
  text: string;
}

export interface SmsResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);
  private readonly apiKey: string | null;
  private readonly apiUrl: string | null;

  constructor(private config: ConfigService) {
    this.apiKey = this.config.get<string>('SMS_API_KEY') ?? null;
    this.apiUrl = this.config.get<string>('SMS_API_URL') ?? null;
  }

  async sendSms(phone: string, text: string): Promise<SmsResult> {
    if (!this.apiKey || !this.apiUrl) {
      this.logger.warn('SMS API konfiguratsiya qilmagan');
      return {
        success: false,
        error: 'SMS API konfiguratsiya qilmagan',
      };
    }

    try {
      const response = await fetch(this.apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          to: phone,
          message: text,
        }),
      });

      const data = await response.json();

      if (response.ok) {
        return {
          success: true,
          messageId: data.messageId,
        };
      }

      return {
        success: false,
        error: data.message || 'SMS yuborishda xatolik',
      };
    } catch (error) {
      return {
        success: false,
        error: 'SMS xizmatiga ulanib bo\'lmadi',
      };
    }
  }

  async sendMatchNotification(phone: string, matchData: {
    fromCity: string;
    toCity: string;
    type: string;
  }): Promise<SmsResult> {
    const oppositeType = matchData.type === 'driver' ? 'yo\'lovchi' : 'haydovchi';
    const text = `TaxiHub: ${matchData.fromCity} → ${matchData.toCity} yo'nalishida ${oppositeType} topildi!`;

    return this.sendSms(phone, text);
  }

  async sendWelcomeSms(phone: string, firstName: string): Promise<SmsResult> {
    const text = `Salom ${firstName}! TaxiHub AI ga xush kelibsiz! Taksi xizmatlaridan foydalanish uchun botga yozing.`;

    return this.sendSms(phone, text);
  }
}
