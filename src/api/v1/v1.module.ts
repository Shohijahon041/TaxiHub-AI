import { Module } from '@nestjs/common';
import { PostsV1Controller } from './posts.controller';
import { UsersV1Controller } from './users.controller';
import { BookingsV1Controller } from './bookings.controller';
import { SearchV1Controller } from './search.controller';
import { StatsV1Controller } from './stats.controller';

@Module({
  controllers: [
    PostsV1Controller,
    UsersV1Controller,
    BookingsV1Controller,
    SearchV1Controller,
    StatsV1Controller,
  ],
})
export class ApiV1Module {}
