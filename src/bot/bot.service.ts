import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Telegraf } from 'telegraf';
import { ParserService } from '../parser/parser.service';
import { PostsService } from 'src/posts/posts.service';
import { SearchService } from 'src/search/search.service';

@Injectable()
export class BotService implements OnModuleInit {
  private readonly logger = new Logger(BotService.name);

  private bot: Telegraf;

  constructor(
    private config: ConfigService,
    private parser: ParserService,
    private posts: PostsService,
    private search: SearchService,
) {}
  async onModuleInit() {
    try {
      this.logger.log('====================================');
      this.logger.log('🚕 TaxiHub AI ishga tushmoqda...');
      this.logger.log('====================================');

      const token = this.configService.get<string>('BOT_TOKEN');

      if (!token) {
        throw new Error(
          'BOT_TOKEN topilmadi. .env faylni tekshiring',
        );
      }

      this.logger.log('✅ BOT_TOKEN topildi');

      this.bot = new Telegraf(token);

      this.logger.log('🔗 Telegram API tekshirilmoqda...');

      const botInfo = await this.bot.telegram.getMe();

      this.logger.log('✅ Telegram API ishlayapti');
      this.logger.log(`ID: ${botInfo.id}`);
      this.logger.log(`Username: @${botInfo.username}`);
      this.logger.log(`Name: ${botInfo.first_name}`);


      // Webhook bo'lsa o'chiramiz
      await this.bot.telegram.deleteWebhook({
        drop_pending_updates: true,
      });

      this.logger.log('✅ Webhook tozalandi');


      // Hozircha barcha xabarlarni ko'ramiz
      this.bot.on('message', async (ctx) => {

        console.log('');
        console.log('==============================');
        console.log('📨 YANGI XABAR KELDI');

        console.log(
          'Chat ID:',
          ctx.chat.id,
        );

        console.log(
          'Chat turi:',
          ctx.chat.type,
        );


        if ('title' in ctx.chat) {
          console.log(
            'Gruppa:',
            ctx.chat.title,
          );
        }


        if (ctx.from) {
          console.log(
            'User:',
            ctx.from.username ||
            ctx.from.first_name,
          );
        }


        if ('text' in ctx.message) {


 const text = ctx.message.text;


 console.log(
   'Matn:',
   text,
 );



 const result =
   this.parserService.analyze(text);



 console.log(
   'Taxi tahlil:',
   result,
 );


}

        console.log('==============================');
        console.log('');

      });



      this.logger.log('⏳ Polling boshlanmoqda...');


      this.bot.launch({
  dropPendingUpdates: true,
})
.then(() => {
  this.logger.log('🤖 TaxiHub AI BOT ISHGA TUSHDI');
})
.catch((error) => {
  this.logger.error('Polling xatosi');
  console.error(error);
});


      this.logger.log('====================================');
      this.logger.log('🚖 Xabarlarni kutmoqda...');
      this.logger.log('====================================');



      process.once(
        'SIGINT',
        () => {
          this.bot.stop('SIGINT');
        },
      );


      process.once(
        'SIGTERM',
        () => {
          this.bot.stop('SIGTERM');
        },
      );


    } catch (error) {

      this.logger.error(
        '❌ BOT ISHGA TUSHMADI',
      );

      console.error(error);

    }
  }
}