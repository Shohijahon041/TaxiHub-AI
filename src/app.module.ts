import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { BotModule } from './bot/bot.module';
import { ParserModule } from './parser/parser.module';
import { DatabaseModule } from './database/database.module';
import { PostsModule } from './posts/posts.module';
import { SearchModule } from './search/search.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),

    DatabaseModule,
    PostsModule,
    ParserModule,
    BotModule,
    SearchModule,
  ],
})
export class AppModule {}