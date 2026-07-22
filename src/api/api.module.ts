import { Module } from '@nestjs/common';
import { ApiController } from './api.controller';
import { ApiModule as ApiIntegrationModule } from './api-integration.module';

@Module({
  imports: [ApiIntegrationModule],
  controllers: [ApiController],
})
export class ApiModule {}
