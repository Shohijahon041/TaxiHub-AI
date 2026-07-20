import { Injectable } from "@nestjs/common";
import { PostsService } from "../posts/posts.service";

@Injectable()
export class CommandHandler {

  constructor(
    private readonly posts: PostsService,
  ) {}

  async stats(ctx:any){

    const today =
      await this.posts.totalToday();

    const drivers =
      await this.posts.totalDrivers();

    const passengers =
      await this.posts.totalPassengers();

    await ctx.reply(

`📊 TaxiHub AI

📅 Bugun: ${today}

🚖 Haydovchi: ${drivers}

🧍 Yo'lovchi: ${passengers}`

    );

  }

}