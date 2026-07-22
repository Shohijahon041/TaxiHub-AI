import { Module } from '@nestjs/common';
import { SpamService } from './spam.service';

@Module({
  providers: [SpamService],
  exports: [SpamService],
})
export class SpamModule {}
