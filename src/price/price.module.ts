import { Module } from '@nestjs/common';
import { PriceService } from './price.service';
import { LocationModule } from '../location/location.module';
import { DatabaseModule } from '../database/database.module';
import { AiModule } from '../ai/ai.module';

@Module({
  imports: [LocationModule, DatabaseModule, AiModule],
  providers: [PriceService],
  exports: [PriceService],
})
export class PriceModule {}
