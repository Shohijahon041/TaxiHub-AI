import { Module } from '@nestjs/common';

import { BotService } from './bot.service';
import { ParserModule } from '../parser/parser.module';
import { PostsModule } from '../posts/posts.module';
import { SearchModule } from '../search/search.module';
import { DatabaseModule } from '../database/database.module';
import { HandlersModule } from './handlers/handlers.module';
import { UserModule } from '../user/user.module';
import { NotificationModule } from '../notification/notification.module';
import { FavoritesModule } from '../favorites/favorites.module';
import { RatingModule } from '../rating/rating.module';
import { I18nModule } from '../i18n/i18n.module';
import { AdminModule } from '../admin/admin.module';
import { DriverModule } from '../driver/driver.module';
import { SpamModule } from '../spam/spam.module';
import { LocationModule } from '../location/location.module';
import { PriceModule } from '../price/price.module';
import { VerificationModule } from '../verification/verification.module';
import { GroupModule } from '../group/group.module';
import { AiModule } from '../ai/ai.module';
import { ProfileModule } from '../profile/profile.module';
import { BookingModule } from '../booking/booking.module';
import { SchedulerModule } from '../scheduler/scheduler.module';

@Module({
  imports: [
    ParserModule,
    DatabaseModule,
    SearchModule,
    PostsModule,
    HandlersModule,
    UserModule,
    NotificationModule,
    FavoritesModule,
    RatingModule,
    I18nModule,
    AdminModule,
    DriverModule,
    SpamModule,
    LocationModule,
    PriceModule,
    VerificationModule,
    GroupModule,
    AiModule,
    ProfileModule,
    BookingModule,
    SchedulerModule,
  ],
  providers: [BotService],
  exports: [BotService],
})
export class BotModule {}
