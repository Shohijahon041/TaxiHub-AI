import { Module } from "@nestjs/common";
import { PostsService } from "./posts.service";
import { DatabaseModule } from "../database/database.module";

@Module({
  imports: [DatabaseModule],
  providers: [PostsService],
  exports: [PostsService],
})
export class PostsModule {}
