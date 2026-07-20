import { Module } from '@nestjs/common';

import { BotService } from './bot.service';
import { ParserModule } from '../parser/parser.module';
import { PostsModule } from '../posts/posts.module';
import { SearchModule } from '../search/search.module';
import { DatabaseModule } from 'src/database/database.module';

@Module({
  imports: [
    ParserModule,
    DatabaseModule,
    SearchModule,
    PostsModule,
  ],
  providers: [BotService],
})
export class BotModule {}