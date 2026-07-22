import { Module } from '@nestjs/common';
import { MatchingService } from './matching.service';
import { SearchModule } from '../search/search.module';

@Module({
  imports: [SearchModule],
  providers: [MatchingService],
  exports: [MatchingService],
})
export class MatchingModule {}
