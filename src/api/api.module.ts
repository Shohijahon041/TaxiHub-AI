import { Module } from '@nestjs/common';
import { ApiController } from './api.controller';
import { ApiModule as ApiIntegrationModule } from './api-integration.module';
import { ApiV1Module } from './v1/v1.module';

@Module({
  imports: [ApiIntegrationModule, ApiV1Module],
  controllers: [ApiController],
})
export class ApiModule {}
