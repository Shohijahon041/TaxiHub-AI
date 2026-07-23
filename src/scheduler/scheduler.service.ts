import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PostsService } from '../posts/posts.service';
import { TaxiPost } from '@prisma/client';

@Injectable()
export class SchedulerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SchedulerService.name);
  private intervals: NodeJS.Timeout[] = [];
  private expiredCallbacks: ((posts: TaxiPost[]) => Promise<void>)[] = [];

  constructor(private postsService: PostsService) {}

  onModuleInit() {
    this.startAutoCleanup();
    this.startExpirationCheck();
    this.logger.log('⏰ Scheduler ishga tushdi');
  }

  onExpired(callback: (posts: TaxiPost[]) => Promise<void>) {
    this.expiredCallbacks.push(callback);
  }

  private startExpirationCheck() {
    const EXPIRE_INTERVAL = 5 * 60 * 1000;

    const interval = setInterval(async () => {
      try {
        const expired = await this.postsService.findExpired();
        if (expired.length > 0) {
          this.logger.log(`⏰ ${expired.length} ta muddati tugagan e'lon topildi`);

          for (const post of expired) {
            await this.postsService.expirePost(post.id);
          }

          for (const cb of this.expiredCallbacks) {
            await cb(expired);
          }
        }
      } catch (error) {
        this.logger.error('Muddat tekshirishda xatolik:', error);
      }
    }, EXPIRE_INTERVAL);

    this.intervals.push(interval);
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
    this.logger.log("⏰ Scheduler to'xtatildi");
  }

  onModuleDestroy() {
    this.stopAll();
  }
}
