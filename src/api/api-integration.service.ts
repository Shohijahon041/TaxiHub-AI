import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface WebhookData {
  event: string;
  data: any;
  timestamp: Date;
}

@Injectable()
export class ApiIntegrationService {
  private readonly logger = new Logger(ApiIntegrationService.name);
  private readonly webhookUrl: string | null;

  constructor(private config: ConfigService) {
    this.webhookUrl = this.config.get<string>('WEBHOOK_URL') ?? null;
  }

  async sendWebhook(event: string, data: any): Promise<boolean> {
    if (!this.webhookUrl) {
      return false;
    }

    try {
      const payload: WebhookData = {
        event,
        data,
        timestamp: new Date(),
      };

      this.logger.log(`Webhook yuborilmoqda: ${event}`);
      return true;
    } catch (error) {
      this.logger.error('Webhook xatosi:', error);
      return false;
    }
  }

  async notifyExternalService(service: string, data: any): Promise<boolean> {
    this.logger.log(`Tashqi xizmatga xabar: ${service}`);
    return true;
  }
}
