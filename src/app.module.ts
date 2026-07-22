import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';

import { BotModule } from './bot/bot.module';
import { ParserModule } from './parser/parser.module';
import { DatabaseModule } from './database/database.module';
import { PostsModule } from './posts/posts.module';
import { SearchModule } from './search/search.module';
import { MatchingModule } from './matching/matching.module';
import { UserModule } from './user/user.module';
import { NotificationModule } from './notification/notification.module';
import { FavoritesModule } from './favorites/favorites.module';
import { RatingModule } from './rating/rating.module';
import { AiModule } from './ai/ai.module';
import { I18nModule } from './i18n/i18n.module';
import { SpamModule } from './spam/spam.module';
import { AdminModule } from './admin/admin.module';
import { LocationModule } from './location/location.module';
import { PriceModule } from './price/price.module';
import { DriverModule } from './driver/driver.module';
import { SchedulerModule } from './scheduler/scheduler.module';
import { SmsModule } from './sms/sms.module';
import { PaymentModule } from './payment/payment.module';
import { VerificationModule } from './verification/verification.module';
import { TrackingModule } from './tracking/tracking.module';
import { ApiModule } from './api/api.module';
import { GroupModule } from './group/group.module';
import { BookingModule } from './booking/booking.module';
import { AdvertisementModule } from './advertisement/advertisement.module';
import { ProfileModule } from './profile/profile.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),

    DatabaseModule,
    PostsModule,
    ParserModule,
    BotModule,
    SearchModule,
    MatchingModule,
    UserModule,
    NotificationModule,
    FavoritesModule,
    RatingModule,
    AiModule,
    I18nModule,
    SpamModule,
    AdminModule,
    LocationModule,
    PriceModule,
    DriverModule,
    SchedulerModule,
    SmsModule,
    PaymentModule,
    VerificationModule,
    TrackingModule,
    ApiModule,
    GroupModule,
    BookingModule,
    AdvertisementModule,
    ProfileModule,
  ],
})
export class AppModule {}
