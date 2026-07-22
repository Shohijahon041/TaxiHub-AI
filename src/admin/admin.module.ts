import { Module } from '@nestjs/common';
import { AdminService } from './admin.service';
import { SpamModule } from '../spam/spam.module';

@Module({
  imports: [SpamModule],
  providers: [AdminService],
  exports: [AdminService],
})
export class AdminModule {}
