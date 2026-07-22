import { Module } from "@nestjs/common";

import { ParserModule } from "../../parser/parser.module";
import { PostsModule } from "../../posts/posts.module";
import { SearchModule } from "../../search/search.module";
import { MatchingModule } from "../../matching/matching.module";
import { UserModule } from "../../user/user.module";
import { NotificationModule } from "../../notification/notification.module";
import { FavoritesModule } from "../../favorites/favorites.module";
import { RatingModule } from "../../rating/rating.module";
import { AiModule } from "../../ai/ai.module";
import { I18nModule } from "../../i18n/i18n.module";
import { SpamModule } from "../../spam/spam.module";
import { AdminModule } from "../../admin/admin.module";
import { DriverModule } from "../../driver/driver.module";
import { LocationModule } from "../../location/location.module";
import { PriceModule } from "../../price/price.module";
import { VerificationModule } from "../../verification/verification.module";
import { GroupModule } from "../../group/group.module";
import { BookingModule } from "../../booking/booking.module";
import { AdvertisementModule } from "../../advertisement/advertisement.module";
import { ProfileModule } from "../../profile/profile.module";

import { MessageHandler } from "./message.handler";
import { CommandHandler } from "./command.handler";

@Module({
  imports: [
    ParserModule,
    PostsModule,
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
    DriverModule,
    LocationModule,
    PriceModule,
    VerificationModule,
    GroupModule,
    BookingModule,
    AdvertisementModule,
    ProfileModule,
  ],
  providers: [MessageHandler, CommandHandler],
  exports: [MessageHandler, CommandHandler],
})
export class HandlersModule {}
