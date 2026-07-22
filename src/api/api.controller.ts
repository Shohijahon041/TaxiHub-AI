import { Controller, Get, Post, Body, Param } from '@nestjs/common';
import { ApiIntegrationService } from './api-integration.service';

@Controller('api')
export class ApiController {
  constructor(private apiService: ApiIntegrationService) {}

  @Get('health')
  health() {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      service: 'TaxiHub AI',
    };
  }

  @Get('stats')
  async getStats() {
    return {
      status: 'ok',
      message: 'Statistika API hozircha mavjud emas',
    };
  }

  @Post('webhook')
  async webhook(@Body() body: any) {
    const result = await this.apiService.sendWebhook(body.event, body.data);
    return { success: result };
  }
}
