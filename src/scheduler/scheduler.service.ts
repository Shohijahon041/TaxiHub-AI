import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { PostsService } from '../posts/posts.service';

@Injectable()
export class SchedulerService implements OnModuleInit {
  private readonly logger = new Logger(SchedulerService.name);
  private intervals: NodeJS.Timeout[] = [];

  constructor(private postsService: PostsService) {}

  onModuleInit() {
    this.startAutoCleanup();
    this.logger.log('⏰ Scheduler ishga tushdi');
  }

  private startAutoCleanup() {
    const CLEANUP_INTERVAL = 60 * 60 * 1000;
    const CLEANUP_DAYS = 7;

    const interval = setInterval(async () => {
      try {
        const deleted = await this.postsService.deleteOld(CLEANUP_DAYS);
        if (deleted && deleted.count > 0) {
          this.logger.log(`🧹 ${deleted.count} ta eski e'lon tozalandi`);
        }
      } catch (error) {
        this.logger.error('Tozalashda xatolik:', error);
      }
    }, CLEANUP_INTERVAL);

    this.intervals.push(interval);
  }

  stopAll() {
    this.intervals.forEach(clearInterval);
    this.intervals = [];
    this.logger.log('⏰ Scheduler to\'xtatildi');
  }
}
