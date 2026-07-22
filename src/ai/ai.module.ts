import { Module } from '@nestjs/common';
import { AiService } from './ai.service';
import { LearningService } from './learning.service';
import { LocalClassifier } from './local-classifier';
import { DatabaseModule } from '../database/database.module';

@Module({
  imports: [DatabaseModule],
  providers: [AiService, LearningService, LocalClassifier],
  exports: [AiService, LearningService, LocalClassifier],
})
export class AiModule {}
