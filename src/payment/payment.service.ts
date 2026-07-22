import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface PaymentRequest {
  amount: number;
  currency: string;
  description: string;
  returnUrl: string;
}

export interface PaymentResult {
  success: boolean;
  paymentId?: string;
  payUrl?: string;
  error?: string;
}

@Injectable()
export class PaymentService {
  private readonly logger = new Logger(PaymentService.name);
  private readonly merchantId: string | null;
  private readonly secretKey: string | null;

  constructor(private config: ConfigService) {
    this.merchantId = this.config.get<string>('PAYMENT_MERCHANT_ID') ?? null;
    this.secretKey = this.config.get<string>('PAYMENT_SECRET_KEY') ?? null;
  }

  async createPayment(data: PaymentRequest): Promise<PaymentResult> {
    if (!this.merchantId || !this.secretKey) {
      return {
        success: false,
        error: 'To\'lov tizimi konfiguratsiya qilmagan',
      };
    }

    try {
      this.logger.log(`To'lov yaratilmoqda: ${data.amount} ${data.currency}`);

      return {
        success: true,
        paymentId: `PAY-${Date.now()}`,
        payUrl: `https://payment.example.com/pay?amount=${data.amount}`,
      };
    } catch (error) {
      return {
        success: false,
        error: 'To\'lov yaratishda xatolik',
      };
    }
  }

  async checkPayment(paymentId: string): Promise<{ status: string; paid: boolean }> {
    return {
      status: 'pending',
      paid: false,
    };
  }

  formatPaymentLink(result: PaymentResult): string {
    if (!result.success) {
      return `❌ To'lov xatosi: ${result.error}`;
    }

    const lines = [
      '💳 To\'lov',
      '',
      `🆔 To'lov ID: ${result.paymentId}`,
      '',
      'To\'lovni amalga oshirish uchun havolani bosing:',
      result.payUrl ?? '',
    ];

    return lines.join('\n');
  }
}
