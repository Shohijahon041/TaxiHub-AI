import { Injectable, Logger } from "@nestjs/common";
import { ParserService } from "../parser/parser.service";
import { PostsService } from "../posts/posts.service";

@Injectable()
export class MessageHandler {

  private readonly logger =
    new Logger(MessageHandler.name);

  constructor(
    private readonly parser: ParserService,
    private readonly posts: PostsService,
  ) {}

  async handle(ctx: any) {

    if (!("text" in ctx.message)) return;

    const text = ctx.message.text;

    const parsed =
      this.parser.analyze(text);

    if (!parsed) return;

    this.logger.log(parsed);

    const duplicate =
      await this.posts.findDuplicate(
        parsed.phone,
        parsed.fromCity,
        parsed.toCity,
        parsed.type,
      );

    if (duplicate) {

      this.logger.log(
        "Duplicate post",
      );

      return;

    }

    await this.posts.create({

      chatId:
        String(ctx.chat.id),

      groupName:
        "title" in ctx.chat
          ? ctx.chat.title
          : "",

      userId:
        String(ctx.from.id),

      username:
        ctx.from.username,

      type:
        parsed.type,

      phone:
        parsed.phone,

      fromCity:
        parsed.fromCity,

      toCity:
        parsed.toCity,

      seats:
        parsed.seats,

      car:
        parsed.car,

      text,

    });

    this.logger.log(
      "Saved to database",
    );

  }

}