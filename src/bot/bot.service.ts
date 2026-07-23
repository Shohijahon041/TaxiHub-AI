import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Telegraf, Markup } from 'telegraf';
import { ParserService } from '../parser/parser.service';
import { PostsService } from '../posts/posts.service';
import { SearchService } from '../search/search.service';
import { CommandHandler } from './handlers/command.handler';
import { MessageHandler } from './handlers/message.handler';
import { UserService } from '../user/user.service';
import { FavoritesService } from '../favorites/favorites.service';
import { NotificationService } from '../notification/notification.service';
import { RatingService } from '../rating/rating.service';
import { I18nService } from '../i18n/i18n.service';
import { AdminService } from '../admin/admin.service';
import { DriverService } from '../driver/driver.service';
import { GroupService } from '../group/group.service';
import { PriceService } from '../price/price.service';
import { PrismaService } from '../database/prisma.service';
import { formatPhoneDisplay } from '../common/phone.util';
import { LearningService } from '../ai/learning.service';
import { ProfileService } from '../profile/profile.service';
import { BookingService } from '../booking/booking.service';
import { LocalClassifier } from '../ai/local-classifier';
import { CITIES } from '../common/cities';
import { CARS } from '../common/cars';
import { SchedulerService } from '../scheduler/scheduler.service';
import { TaxiPost } from '@prisma/client';

@Injectable()
export class BotService implements OnApplicationBootstrap {
  private readonly logger = new Logger(BotService.name);
  private bot!: Telegraf;
  private pendingPosts = new Map<string, { type: string; car?: string; fromCity: string; toCity: string }>();
  private pendingBookings = new Map<string, { postId?: number; fromCity?: string; toCity?: string; type: string; awaiting?: string }>();

  constructor(
    private config: ConfigService,
    private parser: ParserService,
    private posts: PostsService,
    private search: SearchService,
    private commandHandler: CommandHandler,
    private messageHandler: MessageHandler,
    private userService: UserService,
    private favoritesService: FavoritesService,
    private notificationService: NotificationService,
    private ratingService: RatingService,
    private i18n: I18nService,
    private adminService: AdminService,
    private driverService: DriverService,
    private groupService: GroupService,
    private priceService: PriceService,
    private prisma: PrismaService,
    private learningService: LearningService,
    private profileService: ProfileService,
    private bookingService: BookingService,
    private localClassifier: LocalClassifier,
    private schedulerService: SchedulerService,
  ) {}

  async onApplicationBootstrap() {
    try {
      this.logger.log('====================================');
      this.logger.log('🚕 TaxiHub AI ishga tushmoqda...');
      this.logger.log('====================================');

      const token = this.config.get<string>('BOT_TOKEN');
      if (!token) {
        throw new Error('BOT_TOKEN topilmadi. .env faylni tekshiring');
      }

      this.logger.log('✅ BOT_TOKEN topildi');

      this.bot = new Telegraf(token, { handlerTimeout: 90000 });

      this.logger.log('🔗 Telegram API tekshirilmoqda...');
      const botInfo = await this.bot.telegram.getMe();

      this.logger.log('✅ Telegram API ishlayapti');
      this.logger.log(`ID: ${botInfo.id}`);
      this.logger.log(`Username: @${botInfo.username}`);
      this.logger.log(`Name: ${botInfo.first_name}`);

      await this.bot.telegram.deleteWebhook({ drop_pending_updates: true });
      this.logger.log('✅ Webhook tozalandi');

      await new Promise(r => setTimeout(r, 2000));

      try {
        await this.bot.telegram.callApi('getUpdates', { offset: -1, limit: 1, timeout: 0 });
      } catch {}
      await new Promise(r => setTimeout(r, 1000));

      this.registerCommands();
      this.registerCallbacks();
      this.registerGroupEvents();
      this.registerKeyboardHandlers();

      await this.localClassifier.train();
      this.registerContactHandler();

      this.bot.on('message', async (ctx) => {
        try {
          if ('text' in ctx.message) {
            const telegramId = String(ctx.from.id);
            const pending = this.pendingBookings.get(telegramId);
            if (pending?.awaiting) {
              const cityName = ctx.message.text.trim();
              const CITIES_LOWER = CITIES.map(c => c.toLowerCase());
              const matchedCity = CITIES.find(c => c.toLowerCase() === cityName.toLowerCase());

              if (!matchedCity) {
                await ctx.reply('❌ Shahar topilmadi. Qaytadan kiriting yoki tugmalardan tanlang.');
                return;
              }

              this.pendingBookings.delete(telegramId);

              if (pending.awaiting === 'bp_custom_from') {
                await ctx.reply(`🧍 ${matchedCity} dan qayerga ketasiz?`, Markup.inlineKeyboard([
                  [Markup.button.callback('Toshkent', `bp_to_${matchedCity}_Toshkent`), Markup.button.callback('Samarqand', `bp_to_${matchedCity}_Samarqand`)],
                  [Markup.button.callback('Buxoro', `bp_to_${matchedCity}_Buxoro`), Markup.button.callback('Namangan', `bp_to_${matchedCity}_Namangan`)],
                  [Markup.button.callback('Andijon', `bp_to_${matchedCity}_Andijon`), Markup.button.callback('Farg\'ona', `bp_to_${matchedCity}_Farg\'ona`)],
                  [Markup.button.callback('🏙 Boshqa viloyat', 'book_as_passenger')],
                  [Markup.button.callback('🔙 Orqaga', 'book_as_passenger')],
                ]));
              } else if (pending.awaiting === 'bd_custom_to') {
                await ctx.reply(`🚖 ${matchedCity} ga qayerdan borasiz?`, Markup.inlineKeyboard([
                  [Markup.button.callback('Toshkent', `bd_from_Toshkent_${matchedCity}`), Markup.button.callback('Samarqand', `bd_from_Samarqand_${matchedCity}`)],
                  [Markup.button.callback('Buxoro', `bd_from_Buxoro_${matchedCity}`), Markup.button.callback('Namangan', `bd_from_Namangan_${matchedCity}`)],
                  [Markup.button.callback('Andijon', `bd_from_Andijon_${matchedCity}`), Markup.button.callback('Farg\'ona', `bd_from_Farg\'ona_${matchedCity}`)],
                  [Markup.button.callback('🏙 Boshqa viloyat', 'book_as_driver')],
                  [Markup.button.callback('🔙 Orqaga', 'book_as_driver')],
                ]));
              }
              return;
            }
          }
          await this.messageHandler.handle(ctx);
        } catch (error) {
          this.logger.error('Xabarda xatolik:', error);
        }
      });

      this.logger.log('⏳ Polling boshlanmoqda...');

      this.bot.launch({ dropPendingUpdates: true }).then(() => {
        this.logger.log('🤖 TaxiHub AI BOT ISHGA TUSHDI');
      }).catch(async (err: any) => {
        const is409 = err?.message?.includes('409') || err?.response?.error_code === 409;
        if (is409) {
          this.logger.warn('⚠️ 409 Conflict — 5s kutib qayta urinish...');
          await new Promise(r => setTimeout(r, 5000));
          try {
            await this.bot.telegram.callApi('getUpdates', { offset: -1, limit: 1, timeout: 0 });
          } catch {}
          await new Promise(r => setTimeout(r, 1000));
          this.bot.launch({ dropPendingUpdates: true }).then(() => {
            this.logger.log('🤖 TaxiHub AI BOT ISHGA TUSHDI (retry)');
          }).catch((err2) => this.logger.error('❌ Bot polling boshlanmadi:', err2.message ?? err2));
        } else {
          this.logger.error('❌ Bot polling boshlanmadi:', err.message ?? err);
        }
      });

      this.logger.log('====================================');
      this.logger.log('🚖 Xabarlarni kutmoqda...');
      this.logger.log('====================================');

      this.schedulerService.onExpired(async (expiredPosts: TaxiPost[]) => {
        await this.notifyExpiredPosts(expiredPosts);
      });

      const gracefulShutdown = () => {
        this.logger.log('🛑 Bot to\'xtatilmoqda...');
        this.bot.stop('shutdown');
        process.exit(0);
      };
      process.once('SIGINT', gracefulShutdown);
      process.once('SIGTERM', gracefulShutdown);
    } catch (error) {
      this.logger.error('❌ BOT ISHGA TUSHMADI');
      console.error(error);
    }
  }

  private registerKeyboardHandlers() {
    const handlers: Record<string, (ctx: any) => Promise<void>> = {
      '🔍 Qidirish': (ctx) => this.commandHandler.search(ctx),
      '📊 Statistika': (ctx) => this.commandHandler.stats(ctx),
      '📝 E\'lon yaratish': (ctx) => this.commandHandler.createPost(ctx),
      '🎫 Bron qilish': (ctx) => this.commandHandler.book(ctx),
      '👤 Profil': (ctx) => this.commandHandler.profile(ctx),
      '🔔 Xabarlar': (ctx) => this.commandHandler.notifications(ctx),
      '⭐ Sevimlilar': (ctx) => this.commandHandler.favorites(ctx),
      '💰 Narx': (ctx) => this.commandHandler.price(ctx),
      '📢 Reklamalar': (ctx) => this.commandHandler.ads(ctx),
      '🟢 Onlayn': (ctx) => this.commandHandler.online(ctx),
      'ℹ️ Yordam': (ctx) => this.commandHandler.help(ctx),
    };

    for (const [text, handler] of Object.entries(handlers)) {
      this.bot.hears(text, async (ctx) => {
        try {
          await handler(ctx);
        } catch (error) {
          this.logger.error(`Keyboard "${text}" xatosi:`, error);
          await ctx.reply('⚠️ Xatolik yuz berdi. Qaytadan urinib ko\'ring.');
        }
      });
    }

    this.bot.hears('🚖 Haydovchilar', async (ctx) => {
      try {
        const results = await this.search.drivers();
        if (results.length === 0) {
          await ctx.reply('😕 Hozircha haydovchilar yo\'q.');
          return;
        }
        const lines = [`🚖 Faol haydovchilar (${results.length} ta):`, ''];
        results.slice(0, 20).forEach((item: any, i: number) => {
          const name = item.user ? [item.user.firstName, item.user.lastName].filter(Boolean).join(' ') : '';
          const nick = item.user?.username ? `@${item.user.username}` : '';
          const phone = item.phone ?? item.user?.phone ?? '';
          const phoneDisplay = phone ? formatPhoneDisplay(phone) : '';
          const route = `${item.fromCity ?? '?'} → ${item.toCity ?? '?'}`;
          const car = item.car ?? '';
          const date = new Date(item.createdAt).toLocaleDateString('uz-UZ');
          lines.push(`🔹 ${i + 1}. ${name || nick || 'Noma\'lum'}`);
          if (nick) lines.push(`   📱 ${nick}`);
          if (phoneDisplay) lines.push(`   📞 <a href="tel:+998${phone}">${phoneDisplay}</a>`);
          lines.push(`   📍 ${route}`);
          if (car) lines.push(`   🚗 ${car}`);
          lines.push(`   📅 ${date}`);
          lines.push('');
        });
        if (results.length > 20) lines.push(`... va yana ${results.length - 20} ta`);
        await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
      } catch (error) {
        this.logger.error('Haydovchilar xatosi:', error);
        await ctx.reply('⚠️ Xatolik yuz berdi.');
      }
    });

    this.bot.hears('🧍 Yo\'lovchilar', async (ctx) => {
      try {
        const results = await this.search.passengers();
        if (results.length === 0) {
          await ctx.reply('😕 Hozircha yo\'lovchilar yo\'q.');
          return;
        }
        const lines = [`🧍 Faol yo'lovchilar (${results.length} ta):`, ''];
        results.slice(0, 20).forEach((item: any, i: number) => {
          const name = item.user ? [item.user.firstName, item.user.lastName].filter(Boolean).join(' ') : '';
          const nick = item.user?.username ? `@${item.user.username}` : '';
          const phone = item.phone ?? item.user?.phone ?? '';
          const phoneDisplay = phone ? formatPhoneDisplay(phone) : '';
          const route = `${item.fromCity ?? '?'} → ${item.toCity ?? '?'}`;
          const date = new Date(item.createdAt).toLocaleDateString('uz-UZ');
          lines.push(`🔹 ${i + 1}. ${name || nick || 'Noma\'lum'}`);
          if (nick) lines.push(`   📱 ${nick}`);
          if (phoneDisplay) lines.push(`   📞 <a href="tel:+998${phone}">${phoneDisplay}</a>`);
          lines.push(`   📍 ${route}`);
          lines.push(`   📅 ${date}`);
          lines.push('');
        });
        if (results.length > 20) lines.push(`... va yana ${results.length - 20} ta`);
        await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
      } catch (error) {
        this.logger.error('Yo\'lovchilar xatosi:', error);
        await ctx.reply('⚠️ Xatolik yuz berdi.');
      }
    });

    this.bot.hears('👑 Admin Panel', async (ctx) => {
      const telegramId = String(ctx.from.id);
      if (!this.adminService.isAdmin(telegramId)) {
        await ctx.reply('🚫 Sizda admin huquqi yo\'q.');
        return;
      }
      try {
        await this.commandHandler.admin(ctx);
      } catch (error) {
        this.logger.error('Admin panel xatosi:', error);
      }
    });
  }

  private registerGroupEvents() {
    this.bot.on('my_chat_member', async (ctx) => {
      const chat = ctx.chat;
      const newStatus = ctx.update.my_chat_member?.new_chat_member?.status;

      if (newStatus === 'member' || newStatus === 'administrator') {
        await this.groupService.onBotAddedToGroup(
          String(chat.id),
          'title' in chat ? (chat as any).title : 'Unknown',
          chat.type,
        );
        this.logger.log(`✅ Bot guruhga qo'shildi: ${'title' in chat ? (chat as any).title : 'Unknown'}`);
      } else if (newStatus === 'left' || newStatus === 'kicked') {
        await this.groupService.onBotRemovedFromGroup(String(chat.id));
        this.logger.log(`❌ Bot guruhdan chiqarildi: ${'title' in chat ? (chat as any).title : 'Unknown'}`);
      }
    });
  }

  private registerContactHandler() {
    this.bot.on('contact', async (ctx) => {
      try {
        const telegramId = String(ctx.from.id);
        const phone = ctx.message.contact.phone_number;
        const fullPhone = phone.startsWith('+') ? phone : `+${phone}`;
        const phoneDigits = fullPhone.replace('+', '');

        const pendingBooking = this.pendingBookings.get(telegramId);
        if (pendingBooking) {
          this.pendingBookings.delete(telegramId);

          if (pendingBooking.type === 'from_post' && pendingBooking.postId) {
            const result = await this.bookingService.claimSeat(pendingBooking.postId, telegramId);

            if (!result.success) {
              await ctx.reply(`❌ ${result.message}`, Markup.keyboard([['🔍 Qidirish', '📊 Statistika'], ['📝 E\'lon yaratish', '🎫 Bron qilish'], ['👤 Profil', '🔔 Xabarlar']]).resize());
              return;
            }

            await ctx.reply(
              `✅ Joy olindi!\n\n📍 ${result.fromCity} → ${result.toCity}\n` +
              `👤 Haydovchi: ${result.driverName}\n` +
              `💺 ${result.remainingSeats} ta joy qoldi\n` +
              `📞 Telefon: ${fullPhone}\n\n` +
              `Haydovchi bilan bog'laning!`,
              Markup.keyboard([['🔍 Qidirish', '📊 Statistika'], ['📝 E\'lon yaratish', '🎫 Bron qilish'], ['👤 Profil', '🔔 Xabarlar']]).resize(),
            );

            if (result.driverTelegramId) {
              try {
                await this.bot.telegram.sendMessage(
                  Number(result.driverTelegramId),
                  `🎫 Yangi bron!\n\n` +
                  `📍 ${result.fromCity} → ${result.toCity}\n` +
                  `👤 Yo'lovchi: @${ctx.from.username || ctx.from.first_name}\n` +
                  `📞 +${phoneDigits}\n` +
                  `💺 ${result.remainingSeats} ta joy qoldi\n\n` +
                  `Yo'lovchi bilan bog'laning!`,
                );
              } catch {}
            }

            if (result.isFull) {
              const booked = await this.bookingService.getBookedPassengers(pendingBooking.postId);
              for (const b of booked) {
                if (b.passenger?.telegramId) {
                  try {
                    await this.bot.telegram.sendMessage(
                      Number(b.passenger.telegramId),
                      `🚗 Mashina to'ldi!\n\n📍 ${result.fromCity} → ${result.toCity}\n\nBarcha joylar band. Yo'lga tayyorlaning!`,
                    );
                  } catch {}
                }
              }
              if (result.driverTelegramId) {
                try {
                  await this.bot.telegram.sendMessage(
                    Number(result.driverTelegramId),
                    `🚗 Mashina to'ldi!\n\n📍 ${result.fromCity} → ${result.toCity}\n👥 Barcha joylar band!`,
                  );
                } catch {}
              }
            }
            return;
          }

          if (pendingBooking.type === 'custom' && pendingBooking.fromCity && pendingBooking.toCity) {
            const estimate = await this.priceService.estimatePrice(pendingBooking.fromCity, pendingBooking.toCity);
            await ctx.reply(
              `🎫 Bron yaratildi!\n\n` +
              `📍 ${pendingBooking.fromCity} → ${pendingBooking.toCity}\n` +
              `📞 ${fullPhone}\n` +
              (estimate ? `💰 Taxminiy narx: ${this.priceService.formatPrice(estimate.estimatedPrice)}\n` : '') +
              `\nMos haydovchilar qidirilmoqda...`,
              Markup.keyboard([['🔍 Qidirish', '📊 Statistika'], ['📝 E\'lon yaratish', '🎫 Bron qilish'], ['👤 Profil', '🔔 Xabarlar']]).resize(),
            );

            const posts = await this.posts.findActiveByRoute(pendingBooking.fromCity, pendingBooking.toCity, 'driver');
            if (posts.length > 0) {
              const matchLines = [`🔍 ${posts.length} ta haydovchi topildi:`];
              posts.slice(0, 3).forEach((p, i) => {
                const name = p.username ? `@${p.username}` : (p.user?.username ? `@${p.user.username}` : "Haydovchi");
                matchLines.push(`${i + 1}. ${name} — ${p.car || 'Mashina'}`);
                if (p.phone) matchLines.push(`   📞 +998${p.phone}`);
              });

              try {
                await this.bot.telegram.sendMessage(Number(telegramId), matchLines.join('\n'));
              } catch {}
            }
            return;
          }
        }

        const pending = this.pendingPosts.get(telegramId);
        if (!pending) {
          await ctx.reply(`📱 Telefon raqamingiz qabul qilindi: ${fullPhone}`, Markup.keyboard([['🔍 Qidirish', '📊 Statistika'], ['📝 E\'lon yaratish', '🎫 Bron qilish'], ['👤 Profil', '🔔 Xabarlar']]).resize());
          return;
        }

        this.pendingPosts.delete(telegramId);

        const user = await this.userService.findByTelegramId(telegramId);
        if (!user) {
          await ctx.reply('⚠️ Avval /start buyrug\'ini yuboring.');
          return;
        }

        const saved = await this.posts.create({
          chatId: 'private',
          groupName: 'Bot orqali',
          userId: telegramId,
          username: ctx.from.username ?? null,
          type: pending.type,
          phone: fullPhone,
          fromCity: pending.fromCity,
          toCity: pending.toCity,
          car: pending.car ?? null,
          text: `${pending.type === 'driver' ? 'Mashina' : 'Ketaman'} ${pending.fromCity} ${pending.toCity} ${fullPhone}`,
          keywords: `${pending.fromCity},${pending.toCity}`,
          aiConfidence: 1.0,
          isAiVerified: true,
          seats: null,
          price: null,
        });

        this.search.invalidateCache();

        const oppositeType = pending.type === 'driver' ? 'yo\'lovchi' : 'haydovchi';
        const route = `${pending.fromCity} → ${pending.toCity}`;

        await ctx.reply(
          `✅ E'lon yaratildi!\n\n` +
          `📍 Yo'nalish: ${route}\n` +
          `🚗 Mashina: ${pending.car ?? '-'}\n` +
          `📱 Telefon: ${fullPhone}\n\n` +
          `🔍 Mos ${oppositeType}lar qidirilmoqda...`,
          Markup.keyboard([['🔍 Qidirish', '📊 Statistika'], ['📝 E\'lon yaratish', '🎫 Bron qilish'], ['👤 Profil', '🔔 Xabarlar']]).resize(),
        );

        const opposite = pending.type === 'driver' ? 'passenger' : 'driver';
        const matches = await this.search.findMatches({
          type: opposite,
          fromCity: pending.fromCity,
          toCity: pending.toCity,
        });

        if (matches.length > 0) {
          const matchLines = [`🎉 ${matches.length} ta mos ${oppositeType} topildi:`, ''];
          matches.slice(0, 3).forEach((m: any, i: number) => {
            const name = m.user ? [m.user.firstName, m.user.lastName].filter(Boolean).join(' ') : '';
            const nick = m.user?.username ? `@${m.user.username}` : '';
            const phone2 = m.phone ?? m.user?.phone ?? '';
            const phone2Display = phone2 ? formatPhoneDisplay(phone2) : '';
            matchLines.push(`${i + 1}. ${name || nick || 'Noma\'lum'}`);
            if (phone2Display) matchLines.push(`   📞 <a href="tel:+998${phone2}">${phone2Display}</a>`);
            matchLines.push(`   📍 ${m.fromCity} → ${m.toCity}`);
          });
          await ctx.reply(matchLines.join('\n'), { parse_mode: 'HTML' });
        }

        if (pending.type === 'driver') {
          this.driverService.setOnline(telegramId, pending.fromCity);
        }
      } catch (e) {
        this.logger.error('contact handler xatosi:', e);
      }
    });
  }

  private registerCommands() {
    this.bot.start((ctx) => this.commandHandler.start(ctx));
    this.bot.command('stats', (ctx) => this.commandHandler.stats(ctx));
    this.bot.command('driver', (ctx) => this.commandHandler.driver(ctx));
    this.bot.command('passenger', (ctx) => this.commandHandler.passenger(ctx));
    this.bot.command('search', (ctx) => this.commandHandler.search(ctx));
    this.bot.command('profile', (ctx) => this.commandHandler.profile(ctx));
    this.bot.command('notifications', (ctx) => this.commandHandler.notifications(ctx));
    this.bot.command('favorite', (ctx) => this.commandHandler.favorite(ctx));
    this.bot.command('favorites', (ctx) => this.commandHandler.favorites(ctx));
    this.bot.command('rate', (ctx) => this.commandHandler.rate(ctx));
    this.bot.command('help', (ctx) => this.commandHandler.help(ctx));
    this.bot.command('language', (ctx) => this.commandHandler.language(ctx));
    this.bot.command('price', (ctx) => this.commandHandler.price(ctx));
    this.bot.command('online', (ctx) => this.commandHandler.online(ctx));
    this.bot.command('admin', (ctx) => this.commandHandler.admin(ctx));
    this.bot.command('book', (ctx) => this.commandHandler.book(ctx));
    this.bot.command('create', (ctx) => this.commandHandler.createPost(ctx));
    this.bot.command('ads', (ctx) => this.commandHandler.ads(ctx));
    this.bot.command('mybookings', (ctx) => this.commandHandler.myBookings(ctx));
    this.bot.command('ai_stats', async (ctx) => {
      await ctx.reply(this.localClassifier.formatStats());
    });
  }

  private registerCallbacks() {
    this.bot.action('search_driver', async (ctx) => {
      await ctx.answerCbQuery();
      await ctx.reply('🔍 Qidirish\n\nHaydovchilar yo\'nalishini kiriting:\n/driver [from] [to]');
    });

    this.bot.action('search_passenger', async (ctx) => {
      await ctx.answerCbQuery();
      await ctx.reply('🔍 Qidirish\n\nYo\'lovchi yo\'nalishini kiriting:\n/passenger [from] [to]');
    });

    this.bot.action('search_all', async (ctx) => {
      await ctx.answerCbQuery();
      await ctx.reply('🔍 Qidirish\n\nYo\'nalishni kiriting:\n/search [from] [to]');
    });

    this.bot.action('mark_all_read', async (ctx) => {
      try {
        await ctx.answerCbQuery();
        const telegramId = String(ctx.from.id);
        const user = await this.userService.findByTelegramId(telegramId);
        if (user) {
          await this.notificationService.markAllAsRead(user.id);
          await ctx.reply('✅ Barcha xabarlar o\'qilgan qilindi.');
        }
      } catch (e) {
        this.logger.error('mark_all_read xatosi:', e);
      }
    });

    this.bot.action(/add_favorite_(.+)_(.+)/, async (ctx) => {
      try {
        await ctx.answerCbQuery();
        const from = ctx.match[1];
        const to = ctx.match[2];
        const telegramId = String(ctx.from.id);
        const user = await this.userService.findByTelegramId(telegramId);
        if (user) {
          await this.favoritesService.add(user.id, from, to);
          await ctx.reply(`⭐ ${from} → ${to} sevimlilarga qo'shildi!`);
        }
      } catch (e) {
        this.logger.error('add_favorite xatosi:', e);
      }
    });

    this.bot.action(/view_matches_(.+)_(.+)_(.+)/, async (ctx) => {
      try {
        await ctx.answerCbQuery();
        const type = ctx.match[1];
        const from = ctx.match[2];
        const to = ctx.match[3];

        const results = type === 'driver'
          ? await this.search.drivers(from || undefined, to || undefined)
          : await this.search.passengers(from || undefined, to || undefined);

        if (results.length === 0) {
          await ctx.reply('😕 Mos natija topilmadi.');
          return;
        }

        const lines = [`📋 ${type === 'driver' ? '🚖 Haydovchilar' : '🧍 Yo\'lovchilar'}:`, ''];
        results.slice(0, 10).forEach((item, i) => {
          const name = item.user ? [item.user.firstName, item.user.lastName].filter(Boolean).join(' ') : '';
          const nick = item.user?.username ? `@${item.user.username}` : '';
          const phone = item.phone ?? item.user?.phone ?? '❌';
          const route = `${item.fromCity ?? '?'} → ${item.toCity ?? '?'}`;
          lines.push(`🔹 ${i + 1}. ${name || nick || 'Noma\'lum'}`);
          lines.push(`   📞 ${phone} | 🚗 ${item.car ?? '-'} | 📍 ${route}`);
        });

        await ctx.reply(lines.join('\n'));
      } catch (e) {
        this.logger.error('view_matches xatosi:', e);
      }
    });

    this.bot.action(/view_drivers_(.+)_(.+)/, async (ctx) => {
      try {
        await ctx.answerCbQuery();
        const from = ctx.match[1];
        const to = ctx.match[2];
        const results = await this.search.drivers(from, to);

        if (results.length === 0) {
          await ctx.reply('😕 Haydovchi topilmadi.');
          return;
        }

        const lines = ['🚖 Haydovchilar:', ''];
        results.slice(0, 10).forEach((item, i) => {
          const name = item.user ? [item.user.firstName, item.user.lastName].filter(Boolean).join(' ') : '';
          const nick = item.user?.username ? `@${item.user.username}` : '';
          const phone = item.phone ?? item.user?.phone ?? '';
          const phoneDisplay = phone ? formatPhoneDisplay(phone) : '';
          const route = `${item.fromCity ?? '?'} → ${item.toCity ?? '?'}`;
          const car = item.car ?? '-';
          const seats = item.seats ? ` | 💺 ${item.seats}` : '';
          lines.push(`🔹 ${i + 1}. ${name || nick || 'Noma\'lum'}`);
          if (item.userId) lines.push(`   🆔 ID: ${item.userId}`);
          if (nick) lines.push(`   📱 Telegram: ${nick}`);
          if (phoneDisplay) lines.push(`   📞 <a href="tel:+998${phone}">${phoneDisplay}</a>`);
          lines.push(`   📍 ${route}`);
          lines.push(`   🚗 ${car}${seats}`);
        });

        await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
      } catch (e) {
        this.logger.error('view_drivers xatosi:', e);
      }
    });

    this.bot.action(/view_passengers_(.+)_(.+)/, async (ctx) => {
      try {
        await ctx.answerCbQuery();
        const from = ctx.match[1];
        const to = ctx.match[2];
        const results = await this.search.passengers(from, to);

        if (results.length === 0) {
          await ctx.reply('😕 Yo\'lovchi topilmadi.');
          return;
        }

        const lines = ['🧍 Yo\'lovchilar:', ''];
        results.slice(0, 10).forEach((item, i) => {
          const name = item.user ? [item.user.firstName, item.user.lastName].filter(Boolean).join(' ') : '';
          const nick = item.user?.username ? `@${item.user.username}` : '';
          const phone = item.phone ?? item.user?.phone ?? '';
          const phoneDisplay = phone ? formatPhoneDisplay(phone) : '';
          const route = `${item.fromCity ?? '?'} → ${item.toCity ?? '?'}`;
          lines.push(`🔹 ${i + 1}. ${name || nick || 'Noma\'lum'}`);
          if (item.userId) lines.push(`   🆔 ID: ${item.userId}`);
          if (nick) lines.push(`   📱 Telegram: ${nick}`);
          if (phoneDisplay) lines.push(`   📞 <a href="tel:+998${phone}">${phoneDisplay}</a>`);
          lines.push(`   📍 ${route}`);
        });

        await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
      } catch (e) {
        this.logger.error('view_passengers xatosi:', e);
      }
    });

    this.bot.action(/lang_(\w+)/, async (ctx) => {
      try {
        await ctx.answerCbQuery();
        const locale = ctx.match[1] as 'uz' | 'ru' | 'en';
        this.i18n.setUserLocale(String(ctx.from.id), locale);
        await ctx.reply(`✅ Til o'zgartirildi: ${locale === 'uz' ? "O'zbek" : locale === 'ru' ? 'Русский' : 'English'}`);
      } catch (e) {
        this.logger.error('lang xatosi:', e);
      }
    });

    this.bot.action('toggle_online', async (ctx) => {
      try {
        await ctx.answerCbQuery();
        const telegramId = String(ctx.from.id);
        const status = this.driverService.getStatus(telegramId);

        if (status?.isOnline) {
          this.driverService.setOffline(telegramId);
          await ctx.reply('🔴 Siz oflayn holatga o\'tdingiz.');
        } else {
          this.driverService.setOnline(telegramId);
          await ctx.reply('🟢 Siz onlayn holatga o\'tdingiz.');
        }
      } catch (e) {
        this.logger.error('toggle_online xatosi:', e);
      }
    });

    this.bot.action('verify', async (ctx) => {
      try {
        await ctx.answerCbQuery();
        await ctx.reply(
          '✅ Haydovchi sifatida tasdiqlanish\n\n' +
          'Tasdiqlanish uchun admin bilan bog\'laning yoki hujjatlaringizni yuboring.',
        );
      } catch (e) {
        this.logger.error('verify xatosi:', e);
      }
    });

    this.bot.action('admin_clean', async (ctx) => {
      try {
        await ctx.answerCbQuery();
        const telegramId = String(ctx.from.id);
        if (!this.adminService.isAdmin(telegramId)) {
          await ctx.reply('🚫 Ruxsat yo\'q.');
          return;
        }
        const deleted = await this.adminService.cleanOldPosts(7);
        await ctx.reply(`🧹 ${deleted} ta eski e'lon tozalandi.`);
      } catch (e) {
        this.logger.error('admin_clean xatosi:', e);
      }
    });

    this.bot.action('admin_broadcast', async (ctx) => {
      try {
        await ctx.answerCbQuery();
        const telegramId = String(ctx.from.id);
        if (!this.adminService.isAdmin(telegramId)) {
          await ctx.reply('🚫 Ruxsat yo\'q.');
          return;
        }
        await ctx.reply('📢 Xabar yuborish\n\nXabar matnini kiriting:');
      } catch (e) {
        this.logger.error('admin_broadcast xatosi:', e);
      }
    });

    this.bot.action('admin_groups', async (ctx) => {
      try {
        await ctx.answerCbQuery();
        const telegramId = String(ctx.from.id);
        if (!this.adminService.isAdmin(telegramId)) {
          await ctx.reply('🚫 Ruxsat yo\'q.');
          return;
        }
        const groups = await this.groupService.getAllGroups();
        if (groups.length === 0) {
          await ctx.reply('📋 Hozircha hech qanday guruh yo\'q.\n\nBotni guruhga qo\'shing, avtomatik ro\'yxatga olinadi.');
          return;
        }
        await ctx.reply(this.groupService.formatGroupList(groups));
      } catch (e) {
        this.logger.error('admin_groups xatosi:', e);
      }
    });

    this.bot.action('admin_users', async (ctx) => {
      try {
        await ctx.answerCbQuery();
        const telegramId = String(ctx.from.id);
        if (!this.adminService.isAdmin(telegramId)) {
          await ctx.reply('🚫 Ruxsat yo\'q.');
          return;
        }
        const dashboard = await this.adminService.getDashboard();
        await ctx.reply(`👥 Jami foydalanuvchilar: ${dashboard.totalUsers}`);
      } catch (e) {
        this.logger.error('admin_users xatosi:', e);
      }
    });

    this.bot.action('admin_stats', async (ctx) => {
      try {
        await ctx.answerCbQuery();
        const telegramId = String(ctx.from.id);
        if (!this.adminService.isAdmin(telegramId)) {
          await ctx.reply('🚫 Ruxsat yo\'q.');
          return;
        }
        const dashboard = await this.adminService.getDashboard();
        await ctx.reply(this.adminService.formatDashboard(dashboard));
      } catch (e) {
        this.logger.error('admin_stats xatosi:', e);
      }
    });

    this.bot.action('admin_bookings', async (ctx) => {
      try {
        await ctx.answerCbQuery();
        const telegramId = String(ctx.from.id);
        if (!this.adminService.isAdmin(telegramId)) {
          await ctx.reply('🚫 Ruxsat yo\'q.');
          return;
        }
        await ctx.reply('🎫 Bronlar bo\'limi tez orada ishga tushadi.');
      } catch (e) {
        this.logger.error('admin_bookings xatosi:', e);
      }
    });

    this.bot.action('admin_blocked', async (ctx) => {
      try {
        await ctx.answerCbQuery();
        const telegramId = String(ctx.from.id);
        if (!this.adminService.isAdmin(telegramId)) return;
        const users = await this.prisma.user.findMany({ where: { isActive: false } });
        if (users.length === 0) { await ctx.reply('🚫 Bloklangan foydalanuvchilar yo\'q.'); return; }
        for (const u of users) {
          const name = [u.firstName, u.lastName].filter(Boolean).join(' ') || 'Noma\'lum';
          const nick = u.username ? `@${u.username}` : '';
          await ctx.reply(
            `🚫 ${name} ${nick}\n🆔 ID: ${u.telegramId}`,
            Markup.inlineKeyboard([
              [Markup.button.callback('✅ Blokni o\'chirish', `admin_unblock_${u.telegramId}`)],
            ]),
          );
        }
      } catch (e) { this.logger.error('admin_blocked:', e); }
    });

    this.bot.action('admin_unverified', async (ctx) => {
      try {
        await ctx.answerCbQuery();
        const telegramId = String(ctx.from.id);
        if (!this.adminService.isAdmin(telegramId)) return;
        const users = await this.prisma.user.findMany({ where: { role: 'user' }, orderBy: { postCount: 'desc' }, take: 10 });
        if (users.length === 0) { await ctx.reply('📋 Tasdiqlanmagan foydalanuvchilar yo\'q.'); return; }
        for (const u of users) {
          const name = [u.firstName, u.lastName].filter(Boolean).join(' ') || 'Noma\'lum';
          const nick = u.username ? `@${u.username}` : '';
          await ctx.reply(
            `👤 ${name} ${nick}\n🆔 ID: ${u.telegramId}\n📝 ${u.postCount} e'lon`,
            Markup.inlineKeyboard([
              [
                Markup.button.callback('✅ Tasdiqlash', `admin_verify_${u.telegramId}`),
                Markup.button.callback('🚫 Blok', `admin_block_${u.telegramId}`),
              ],
              [Markup.button.callback('🗑️ O\'chirish', `admin_deluser_${u.telegramId}`)],
            ]),
          );
        }
      } catch (e) { this.logger.error('admin_unverified:', e); }
    });

    this.bot.action(/admin_block_(\d+)/, async (ctx) => {
      try {
        await ctx.answerCbQuery();
        const adminId = String(ctx.from.id);
        if (!this.adminService.isAdmin(adminId)) return;
        const targetId = ctx.match[1];
        await this.adminService.blockUser(targetId);
        await ctx.reply(`🚫 ${targetId} bloklandi.`);
      } catch (e) { this.logger.error('admin_block:', e); }
    });

    this.bot.action(/admin_unblock_(\d+)/, async (ctx) => {
      try {
        await ctx.answerCbQuery();
        const adminId = String(ctx.from.id);
        if (!this.adminService.isAdmin(adminId)) return;
        const targetId = ctx.match[1];
        await this.adminService.unblockUser(targetId);
        await ctx.reply(`✅ ${targetId} bloki ochildi.`);
      } catch (e) { this.logger.error('admin_unblock:', e); }
    });

    this.bot.action(/admin_verify_(.+)/, async (ctx) => {
      try {
        await ctx.answerCbQuery();
        const adminId = String(ctx.from.id);
        if (!this.adminService.isAdmin(adminId)) return;
        const targetId = ctx.match[1];
        const user = await this.prisma.user.findUnique({ where: { telegramId: targetId } });
        if (!user) { await ctx.reply('❌ Foydalanuvchi topilmadi.'); return; }
        await this.adminService.verifyUser(targetId);
        const name = [user.firstName, user.lastName].filter(Boolean).join(' ') || 'Noma\'lum';
        const nick = user.username ? `@${user.username}` : '';
        await ctx.reply(`✅ Tasdiqlandi!\n\n👤 ${name} ${nick}\n🆔 ${targetId}\n🚕 Haydovchi sifatida tasdiqlandi.`);
      } catch (e) { this.logger.error('admin_verify:', e); }
    });

    this.bot.action(/admin_block_(.+)/, async (ctx) => {
      try {
        await ctx.answerCbQuery();
        const adminId = String(ctx.from.id);
        if (!this.adminService.isAdmin(adminId)) return;
        const targetId = ctx.match[1];
        const user = await this.prisma.user.findUnique({ where: { telegramId: targetId } });
        if (!user) { await ctx.reply('❌ Foydalanuvchi topilmadi.'); return; }
        await this.adminService.blockUser(targetId);
        const name = [user.firstName, user.lastName].filter(Boolean).join(' ') || 'Noma\'lum';
        await ctx.reply(`🚫 Bloklandi!\n\n👤 ${name}\n🆔 ${targetId}`);
      } catch (e) { this.logger.error('admin_block:', e); }
    });

    this.bot.action(/admin_unblock_(.+)/, async (ctx) => {
      try {
        await ctx.answerCbQuery();
        const adminId = String(ctx.from.id);
        if (!this.adminService.isAdmin(adminId)) return;
        const targetId = ctx.match[1];
        await this.adminService.unblockUser(targetId);
        await ctx.reply(`✅ Bloki ochildi: ${targetId}`);
      } catch (e) { this.logger.error('admin_unblock:', e); }
    });

    this.bot.action(/admin_deluser_(.+)/, async (ctx) => {
      try {
        await ctx.answerCbQuery();
        const adminId = String(ctx.from.id);
        if (!this.adminService.isAdmin(adminId)) return;
        const targetId = ctx.match[1];
        await this.adminService.deleteUser(targetId);
        await ctx.reply(`🗑️ ${targetId} o'chirildi.`);
      } catch (e) { this.logger.error('admin_deluser:', e); }
    });

    this.bot.action('admin_routes', async (ctx) => {
      try {
        await ctx.answerCbQuery();
        const telegramId = String(ctx.from.id);
        if (!this.adminService.isAdmin(telegramId)) return;
        const text = await this.groupService.formatGroupRoutes();
        await ctx.reply(text);
      } catch (e) { this.logger.error('admin_routes:', e); }
    });

    this.bot.action('admin_learning', async (ctx) => {
      try {
        await ctx.answerCbQuery();
        const telegramId = String(ctx.from.id);
        if (!this.adminService.isAdmin(telegramId)) return;
        const stats = await this.learningService.getStats();
        const text = this.learningService.formatStats(stats);
        await ctx.reply(text);
      } catch (e) { this.logger.error('admin_learning:', e); }
    });

    this.bot.action('book_passenger', async (ctx) => {
      try { await ctx.answerCbQuery(); await this.commandHandler.bookAsPassenger(ctx); } catch (e) { this.logger.error('book_passenger:', e); }
    });

    this.bot.action('book_driver', async (ctx) => {
      try { await ctx.answerCbQuery(); await this.commandHandler.bookAsDriver(ctx); } catch (e) { this.logger.error('book_driver:', e); }
    });

    this.bot.action('create_driver', async (ctx) => {
      try { await ctx.answerCbQuery(); await this.commandHandler.createDriverPost(ctx); } catch (e) { this.logger.error('create_driver:', e); }
    });

    this.bot.action('create_passenger', async (ctx) => {
      try { await ctx.answerCbQuery(); await this.commandHandler.createPassengerPost(ctx); } catch (e) { this.logger.error('create_passenger:', e); }
    });

    this.bot.action('create_ad', async (ctx) => {
      try { await ctx.answerCbQuery(); await ctx.reply('➕ Reklama qo\'shish\n\nReklama sarlavhasini kiriting:'); } catch (e) { this.logger.error('create_ad:', e); }
    });

    this.bot.action('my_ads', async (ctx) => {
      try { await ctx.answerCbQuery(); await ctx.reply('📝 Mening reklamalarim\n\nTez orada ishga tushadi.'); } catch (e) { this.logger.error('my_ads:', e); }
    });

    this.bot.action('back_to_book', async (ctx) => {
      try { await ctx.answerCbQuery(); await this.commandHandler.book(ctx); } catch (e) { this.logger.error('back_to_book:', e); }
    });

    this.bot.action('back_to_create', async (ctx) => {
      try { await ctx.answerCbQuery(); await this.commandHandler.createPost(ctx); } catch (e) { this.logger.error('back_to_create:', e); }
    });

    this.bot.action('back_to_main', async (ctx) => {
      try { await ctx.answerCbQuery(); await this.commandHandler.start(ctx); } catch (e) { this.logger.error('back_to_main:', e); }
    });

    this.bot.action('my_bookings_list', async (ctx) => {
      try { await ctx.answerCbQuery(); await this.commandHandler.myBookings(ctx); } catch (e) { this.logger.error('my_bookings_list:', e); }
    });

    this.bot.action(/book_as_passenger/, async (ctx) => {
      await ctx.answerCbQuery();
      await this.commandHandler.bookAsPassenger(ctx);
    });

    this.bot.action(/book_as_driver/, async (ctx) => {
      await ctx.answerCbQuery();
      await this.commandHandler.bookAsDriver(ctx);
    });

    const safe = (name: string, fn: (ctx: any) => Promise<void>) => {
      return async (ctx: any) => {
        try { await ctx.answerCbQuery(); await fn(ctx); } catch (e) { this.logger.error(`${name}:`, e); }
      };
    };

    this.bot.action(/accept_booking_(\d+)/, safe('accept_booking', async (ctx) => {
      const bookingId = Number(ctx.match[1]);
      const userId = await this.getUserIdFromCtx(ctx);
      if (!userId) return;

      const booking = await this.bookingService.accept(bookingId, userId);
      await ctx.reply(`✅ Bron qabul qilindi!\n\n📍 ${booking.fromCity} → ${booking.toCity}`);

      if (booking.passengerId) {
        const passenger = await this.userService.findById(booking.passengerId);
        if (passenger) {
          try {
            await this.bot.telegram.sendMessage(
              Number(passenger.telegramId),
              `✅ Bron qabul qilindi!\n\n📍 ${booking.fromCity} → ${booking.toCity}\n👤 Haydovchi sizning broni qabul qildi.\n\n📞 Bog'lanish uchun haydovchi bilan gaplashing.`,
            );
          } catch {}
        }
      }
    }));

    this.bot.action(/complete_booking_(\d+)/, safe('complete_booking', async (ctx) => {
      const bookingId = Number(ctx.match[1]);
      const booking = await this.bookingService.complete(bookingId);
      await ctx.reply(`🏁 Bron tugallandi!\n\n📍 ${booking.fromCity} → ${booking.toCity}\n\n⭐ Baholash uchun /rating buyrug'ini ishlating.`);
    }));

    this.bot.action(/cancel_booking_(\d+)/, safe('cancel_booking', async (ctx) => {
      const bookingId = Number(ctx.match[1]);
      const telegramId = String(ctx.from.id);
      const user = await this.userService.findByTelegramId(telegramId);
      if (!user) { await ctx.reply('⚠️ Foydalanuvchi topilmadi.'); return; }

      const booking = await this.bookingService.findById(bookingId);
      if (!booking) { await ctx.reply('❌ Bron topilmadi.'); return; }

      if (booking.passengerId === user.id) {
        const result = await this.bookingService.cancelSeat(bookingId, telegramId);
        await ctx.reply(result.message);
      } else {
        await this.bookingService.cancel(bookingId);
        await ctx.reply(`❌ Bron bekor qilindi.\n\n📍 ${booking.fromCity} → ${booking.toCity}`);
      }

      if (booking.passengerId && booking.driverId) {
        const notifyUserId = booking.passengerId === user.id ? booking.driverId : booking.passengerId;
        const notifier = await this.userService.findById(notifyUserId);
        if (notifier) {
          try {
            await this.bot.telegram.sendMessage(
              Number(notifier.telegramId),
              `❌ Bron bekor qilindi.\n\n📍 ${booking.fromCity} → ${booking.toCity}`,
            );
          } catch {}
        }
      }
    }));

    this.bot.action(/bp_region_(\w+)/, safe('bp_region', async (ctx) => {
      const region = ctx.match[1];
      const REGION_CITIES_MAP: Record<string, string[]> = {
        'Andijon': ['Andijon', 'Asaka', 'Shahrixon', 'Paxtaobod', "Xo'jaobod", 'Marhamat', 'Baliqchi'],
        'Farg\'ona': ["Farg'ona", 'Marg\'ilon', 'Qo\'qon', 'Quva', 'Quvasoy', 'Rishton', 'Oltiariq', 'Beshariq', 'Bag\'dod'],
        'Namangan': ['Namangan', 'Chust', 'Pop', 'Kosonsoy', "To'raqo'rg'on", 'Uychi'],
      };
      const cities = REGION_CITIES_MAP[region] ?? [];
      const buttons: any[][] = [];
      for (let i = 0; i < cities.length; i += 2) {
        const row = [Markup.button.callback(cities[i], `bp_from_${cities[i]}`)];
        if (cities[i + 1]) row.push(Markup.button.callback(cities[i + 1], `bp_from_${cities[i + 1]}`));
        buttons.push(row);
      }
      buttons.push([Markup.button.callback('✏️ Boshqa shahar (yozing)', 'bp_custom_from')]);
      buttons.push([Markup.button.callback('🔙 Orqaga', 'book_as_passenger')]);
      await ctx.reply(`📍 ${region} viloyati — qayerdan ketasiz?`, Markup.inlineKeyboard(buttons));
    }));

    this.bot.action('bp_custom_from', safe('bp_custom_from', async (ctx) => {
      this.pendingBookings.set(String(ctx.from.id), { type: 'custom', awaiting: 'bp_custom_from' });
      await ctx.reply('✏️ Shahar nomini kiriting:\n\nMasalan: Rishton, Shahrixon, Marhamat...');
    }));

    this.bot.action(/bp_from_(\w+)/, safe('bp_from', async (ctx) => {
      const city = ctx.match[1];
      await ctx.reply(`🧍 ${city} dan qayerga ketasiz?`, Markup.inlineKeyboard([
        [Markup.button.callback('Toshkent', `bp_to_${city}_Toshkent`), Markup.button.callback('Samarqand', `bp_to_${city}_Samarqand`)],
        [Markup.button.callback('Buxoro', `bp_to_${city}_Buxoro`), Markup.button.callback('Namangan', `bp_to_${city}_Namangan`)],
        [Markup.button.callback('Andijon', `bp_to_${city}_Andijon`), Markup.button.callback('Farg\'ona', `bp_to_${city}_Farg'ona`)],
        [Markup.button.callback('🔙 Orqaga', 'book_as_passenger')],
      ]));
    }));

    this.bot.action(/bp_to_(\w+)_(\w+)/, safe('bp_to', async (ctx) => {
      const from = ctx.match[1]; const to = ctx.match[2];
      const posts = await this.posts.findActiveByRoute(from, to, 'driver');

      if (posts.length > 0) {
        const lines = [`🎫 ${from} → ${to} yo'nalishida ${posts.length} ta haydovchi topildi:`, ''];
        const buttons: any[] = [];

        posts.slice(0, 5).forEach((p, i) => {
          const name = p.user ? [p.user.firstName, p.user.lastName].filter(Boolean).join(' ') : '';
          const nick = p.username ? `@${p.username}` : (p.user?.username ? `@${p.user.username}` : '');
          lines.push(`${i + 1}. ${name || nick || "Noma'lum"}`);
          if (p.car) lines.push(`   🚗 ${p.car}`);
          if (p.seats != null) lines.push(`   💺 ${p.seats} ta joy`);
          if (p.departureTime) {
            const dep = new Date(p.departureTime);
            lines.push(`   ⏰ ${String(dep.getHours()).padStart(2, '0')}:${String(dep.getMinutes()).padStart(2, '0')}`);
          }
          lines.push('');
          buttons.push([Markup.button.callback(
            `🎫 Bron qilish — ${name || nick || p.car || i + 1}`,
            `book_driver_post_${p.id}`,
          )]);
        });

        buttons.push([Markup.button.callback('📝 O\'zim yozaman', `book_custom_${from}_${to}`)]);
        buttons.push([Markup.button.callback('🔙 Orqaga', 'book_as_passenger')]);

        await ctx.reply(lines.join('\n'), Markup.inlineKeyboard(buttons));
      } else {
        const estimate = await this.priceService.estimatePrice(from, to);
        const priceText = estimate ? `\n💰 Taxminiy narx: ${this.priceService.formatPrice(estimate.estimatedPrice)}` : '';
        await ctx.reply(
          `📍 ${from} → ${to} yo'nalishida hali haydovchi yo'q.${priceText}\n\nO'zingiz bron qilishingiz mumkin:`,
          Markup.inlineKeyboard([
            [Markup.button.callback('📝 Bron yaratish', `book_custom_${from}_${to}`)],
            [Markup.button.callback('🔙 Orqaga', 'book_as_passenger')],
          ]),
        );
      }
    }));

    this.bot.action(/book_driver_post_(\d+)/, safe('book_driver_post', async (ctx) => {
      const postId = Number(ctx.match[1]);
      const post = await this.posts.findById?.(postId);
      if (!post) {
        await ctx.reply('❌ E\'lon topilmadi.');
        return;
      }
      const route = `${post.fromCity} → ${post.toCity}`;
      const name = post.username ? `@${post.username}` : "Haydovchi";
      const seatInfo = post.seats != null ? `💺 ${post.seats} ta joy bor` : '';
      const depTime = post.departureTime ? new Date(post.departureTime) : null;
      const depInfo = depTime ? `⏰ Ketish: ${String(depTime.getHours()).padStart(2, '0')}:${String(depTime.getMinutes()).padStart(2, '0')}` : '';

      await ctx.reply(
        `🎫 Bron qilish\n\n` +
        `📍 ${route}\n` +
        `👤 Haydovchi: ${name}\n` +
        (post.car ? `🚗 ${post.car}\n` : '') +
        seatInfo + '\n' +
        depInfo + '\n\n' +
        `Telefon raqamingizni yuboring yoki o'zingiz kiriting:`,
        Markup.inlineKeyboard([
          [Markup.button.callback('📱 Telefonni yuborish', `send_phone_book_post_${postId}`)],
          [Markup.button.callback('🔙 Orqaga', `bp_to_${post.fromCity}_${post.toCity}`)],
        ]),
      );
    }));

    this.bot.action(/send_phone_book_post_(\d+)/, safe('send_phone_book_post', async (ctx) => {
      const postId = ctx.match[1];
      this.pendingBookings.set(String(ctx.from.id), { postId, type: 'from_post' });
      await ctx.reply('📱 Telefon raqamini yuborish uchun tugmani bosing:', Markup.keyboard([
        Markup.button.contactRequest('📱 Telefon raqamini yuborish'),
      ]).resize().oneTime());
    }));

    this.bot.action(/book_custom_(\w+)_(\w+)/, safe('book_custom', async (ctx) => {
      const from = ctx.match[1]; const to = ctx.match[2];
      const estimate = await this.priceService.estimatePrice(from, to);
      const priceText = estimate ? `\n💰 Taxminiy narx: ${this.priceService.formatPrice(estimate.estimatedPrice)}` : '';
      this.pendingBookings.set(String(ctx.from.id), { fromCity: from, toCity: to, type: 'custom' });
      await ctx.reply(`🎫 Bron so'rovi\n\n📍 ${from} → ${to}${priceText}\n\nTelefon raqamingizni kiriting:`, Markup.inlineKeyboard([
        [Markup.button.callback('📱 Telefonni yuborish', `send_phone_book_${from}_${to}`)],
        [Markup.button.callback('🔙 Orqaga', 'book_as_passenger')],
      ]));
    }));

    this.bot.action(/bd_region_(\w+)/, safe('bd_region', async (ctx) => {
      const region = ctx.match[1];
      const REGION_CITIES_MAP: Record<string, string[]> = {
        'Andijon': ['Andijon', 'Asaka', 'Shahrixon', 'Paxtaobod', "Xo'jaobod", 'Marhamat', 'Baliqchi'],
        'Farg\'ona': ["Farg'ona", 'Marg\'ilon', 'Qo\'qon', 'Quva', 'Quvasoy', 'Rishton', 'Oltiariq', 'Beshariq', 'Bag\'dod'],
        'Namangan': ['Namangan', 'Chust', 'Pop', 'Kosonsoy', "To'raqo'rg'on", 'Uychi'],
      };
      const cities = REGION_CITIES_MAP[region] ?? [];
      const buttons: any[][] = [];
      for (let i = 0; i < cities.length; i += 2) {
        const row = [Markup.button.callback(cities[i], `bd_to_${cities[i]}`)];
        if (cities[i + 1]) row.push(Markup.button.callback(cities[i + 1], `bd_to_${cities[i + 1]}`));
        buttons.push(row);
      }
      buttons.push([Markup.button.callback('✏️ Boshqa shahar (yozing)', 'bd_custom_to')]);
      buttons.push([Markup.button.callback('🔙 Orqaga', 'book_as_driver')]);
      await ctx.reply(`📍 ${region} viloyati — qayerga borasiz?`, Markup.inlineKeyboard(buttons));
    }));

    this.bot.action('bd_custom_to', safe('bd_custom_to', async (ctx) => {
      this.pendingBookings.set(String(ctx.from.id), { type: 'custom', awaiting: 'bd_custom_to' });
      await ctx.reply('✏️ Shahar nomini kiriting:\n\nMasalan: Rishton, Shahrixon, Marhamat...');
    }));

    this.bot.action(/bd_to_(\w+)/, safe('bd_to', async (ctx) => {
      const city = ctx.match[1];
      await ctx.reply(`🚖 ${city} ga qayerdan borasiz?`, Markup.inlineKeyboard([
        [Markup.button.callback('Toshkent', `bd_from_Toshkent_${city}`), Markup.button.callback('Samarqand', `bd_from_Samarqand_${city}`)],
        [Markup.button.callback('Buxoro', `bd_from_Buxoro_${city}`), Markup.button.callback('Namangan', `bd_from_Namangan_${city}`)],
        [Markup.button.callback('Andijon', `bd_from_Andijon_${city}`), Markup.button.callback('Farg\'ona', `bd_from_Farg'ona_${city}`)],
        [Markup.button.callback('🔙 Orqaga', 'book_as_driver')],
      ]));
    }));

    this.bot.action(/bd_from_(\w+)_(\w+)/, safe('bd_from', async (ctx) => {
      const from = ctx.match[1]; const to = ctx.match[2];
      const posts = await this.posts.findActiveByRoute(from, to, 'passenger');

      if (posts.length > 0) {
        const lines = [`🎫 ${from} → ${to} yo'nalishida ${posts.length} ta yo'lovchi topildi:`, ''];
        const buttons: any[] = [];

        posts.slice(0, 5).forEach((p, i) => {
          const name = p.user ? [p.user.firstName, p.user.lastName].filter(Boolean).join(' ') : '';
          const nick = p.username ? `@${p.username}` : (p.user?.username ? `@${p.user.username}` : '');
          lines.push(`${i + 1}. ${name || nick || "Noma'lum"}`);
          if (p.phone) lines.push(`   📞 +998${p.phone}`);
          lines.push('');
          buttons.push([Markup.button.callback(
            `🎫 Bron qabul qilish — ${name || nick || i + 1}`,
            `book_accept_passenger_${p.id}`,
          )]);
        });

        buttons.push([Markup.button.callback('🔙 Orqaga', 'book_as_driver')]);

        await ctx.reply(lines.join('\n'), Markup.inlineKeyboard(buttons));
      } else {
        const estimate = await this.priceService.estimatePrice(from, to);
        const priceText = estimate ? `\n💰 Taxminiy narx: ${this.priceService.formatPrice(estimate.estimatedPrice)}` : '';
        await ctx.reply(
          `📍 ${from} → ${to} yo'nalishida hali yo'lovchi yo'q.${priceText}`,
          Markup.inlineKeyboard([
            [Markup.button.callback('🔙 Orqaga', 'book_as_driver')],
          ]),
        );
      }
    }));

    this.bot.action(/book_accept_passenger_(\d+)/, safe('book_accept_passenger', async (ctx) => {
      const postId = Number(ctx.match[1]);
      const post = await this.posts.findById?.(postId);
      if (!post) {
        await ctx.reply('❌ E\'lon topilmadi.');
        return;
      }

      const passengerName = post.username ? `@${post.username}` : "Yo'lovchi";
      const driverTelegramId = String(ctx.from.id);

      try {
        if (post.userId) {
          await this.bot.telegram.sendMessage(
            Number(post.userId),
            `🎫 Haydovchi sizni topdi!\n\n` +
            `📍 ${post.fromCity} → ${post.toCity}\n` +
            `👤 Haydovchi: @${ctx.from.username || ctx.from.first_name}\n` +
            `📞 Bog'lanish uchun haydovchi bilan gaplashing\n\n` +
            `✅ Qabul qilish uchun /start buyrug'ini bosing va "Bronlar" bo'limiga kiring.`,
          );
        }
      } catch (e) {
        this.logger.error('Passenger ga xabar yuborishda xatolik:', e);
      }

      await ctx.reply(
        `✅ Yo'lovchiga xabar yuborildi!\n\n` +
        `📍 ${post.fromCity} → ${post.toCity}\n` +
        `👤 Yo'lovchi: ${passengerName}\n` +
        (post.phone ? `📞 +998${post.phone}\n` : '') +
        `\nYo'lovchi bilan bog'laning.`,
      );
    }));

    this.bot.action(/send_phone_book_(\w+)_(\w+)/, safe('send_phone', async (ctx) => {
      const from = ctx.match[1]; const to = ctx.match[2];
      this.pendingBookings.set(String(ctx.from.id), { fromCity: from, toCity: to, type: 'custom' });
      await ctx.reply('📱 Telefon raqamini yuborish uchun tugmani bosing:', Markup.keyboard([
        Markup.button.contactRequest('📱 Telefon raqamini yuborish'),
      ]).resize().oneTime());
    }));

    this.bot.action('create_driver_post', safe('create_driver_post', async (ctx) => {
      await this.commandHandler.createDriverPost(ctx);
    }));

    this.bot.action('create_passenger_post', safe('create_passenger_post', async (ctx) => {
      await this.commandHandler.createPassengerPost(ctx);
    }));

    this.bot.action(/dp_car_(.+)/, safe('dp_car', async (ctx) => {
      const car = decodeURIComponent(ctx.match[1]);
      const rows: any[][] = [];
      for (let i = 0; i < CITIES.length; i += 3) {
        rows.push(CITIES.slice(i, i + 3).map(c =>
          Markup.button.callback(c, `dp_from_${encodeURIComponent(c)}_${encodeURIComponent(car)}`)
        ));
      }
      rows.push([Markup.button.callback('🔙 Orqaga', 'create_driver_post')]);
      await ctx.reply(`🚖 ${car} mashinasi bilan\n\nQayerdan qayerga borasiz?`, Markup.inlineKeyboard(rows));
    }));

    this.bot.action(/dp_from_(.+)_(.+)/, safe('dp_from', async (ctx) => {
      const from = decodeURIComponent(ctx.match[1]); const car = decodeURIComponent(ctx.match[2]);
      const cities = CITIES.filter(c => c !== from);
      const rows: any[][] = [];
      for (let i = 0; i < cities.length; i += 3) {
        rows.push(cities.slice(i, i + 3).map(c =>
          Markup.button.callback(c, `dp_full_${encodeURIComponent(from)}_${encodeURIComponent(c)}_${encodeURIComponent(car)}`)
        ));
      }
      rows.push([Markup.button.callback('🔙 Orqaga', `dp_car_${encodeURIComponent(car)}`)]);
      await ctx.reply(`📍 ${from} dan qayerga borasiz?`, Markup.inlineKeyboard(rows));
    }));

    this.bot.action(/dp_full_(.+)_(.+)_(.+)/, safe('dp_full', async (ctx) => {
      const from = decodeURIComponent(ctx.match[1]); const to = decodeURIComponent(ctx.match[2]); const car = decodeURIComponent(ctx.match[3]);
      this.pendingPosts.set(String(ctx.from.id), { type: 'driver', car, fromCity: from, toCity: to });
      await ctx.reply(`✅ E'lon tayyorlanmoqda...\n\n📍 ${from} → ${to}\n🚗 ${car}\n\nTelefon raqamingizni kiriting:`, Markup.keyboard([
        Markup.button.contactRequest('📱 Telefon raqamini yuborish'),
      ]).resize().oneTime());
    }));

    this.bot.action(/pp_from_(.+)/, safe('pp_from', async (ctx) => {
      const city = decodeURIComponent(ctx.match[1]);
      const cities = CITIES.filter(c => c !== city);
      const rows: any[][] = [];
      for (let i = 0; i < cities.length; i += 3) {
        rows.push(cities.slice(i, i + 3).map(c =>
          Markup.button.callback(c, `pp_to_${encodeURIComponent(city)}_${encodeURIComponent(c)}`)
        ));
      }
      rows.push([Markup.button.callback('🔙 Orqaga', 'create_passenger_post')]);
      await ctx.reply(`🧍 ${city} dan qayerga ketasiz?`, Markup.inlineKeyboard(rows));
    }));

    this.bot.action(/pp_to_(.+)_(.+)/, safe('pp_to', async (ctx) => {
      const from = decodeURIComponent(ctx.match[1]); const to = decodeURIComponent(ctx.match[2]);
      this.pendingPosts.set(String(ctx.from.id), { type: 'passenger', fromCity: from, toCity: to });
      await ctx.reply(`✅ E'lon tayyorlanmoqda...\n\n📍 ${from} → ${to}\n\nTelefon raqamingizni kiriting:`, Markup.keyboard([
        Markup.button.contactRequest('📱 Telefon raqamini yuborish'),
      ]).resize().oneTime());
    }));

    this.bot.action('create_new_ad', safe('create_new_ad', async (ctx) => {
      await ctx.reply('➕ Yangi reklama\n\nReklama sarlavhasini kiriting:');
    }));

    this.bot.action('my_ads_list', safe('my_ads_list', async (ctx) => {
      await ctx.reply('📝 Mening reklamalarim\n\nTez orada ishga tushadi.');
    }));

    this.bot.action('my_posts', safe('my_posts', async (ctx) => {
      const telegramId = String(ctx.from.id);
      const posts = await this.prisma.taxiPost.findMany({
        where: { userId: telegramId },
        orderBy: { createdAt: 'desc' },
        take: 10,
      });
      if (posts.length === 0) {
        await ctx.reply('📝 Sizda hali e\'lonlar yo\'q.');
        return;
      }
      const lines = [`📝 Sizning oxirgi ${posts.length} ta e'loningiz:`, ''];
      posts.forEach((p, i) => {
        const route = p.fromCity && p.toCity ? `📍 ${p.fromCity} → ${p.toCity}` : '';
        const car = p.car ? `🚗 ${p.car}` : '';
        const type = p.type === 'driver' ? '🚖 Haydovchi' : '🧍 Yo\'lovchi';
        const date = p.createdAt.toLocaleDateString('uz-UZ');
        lines.push(`${i + 1}. ${type} | ${route} ${car} | ${date}`);
      });
      await ctx.reply(lines.join('\n'));
    }));

    this.bot.action('my_ratings', safe('my_ratings', async (ctx) => {
      const telegramId = String(ctx.from.id);
      const user = await this.userService.findByTelegramId(telegramId);
      if (!user) { await ctx.reply('⚠️ Foydalanuvchi topilmadi.'); return; }
      const ratings = await this.prisma.rating.findMany({
        where: { toUserId: user.id },
        include: { fromUser: true },
        orderBy: { createdAt: 'desc' },
        take: 10,
      });
      if (ratings.length === 0) {
        await ctx.reply('⭐ Sizga hali baho berilmagan.');
        return;
      }
      const lines = ['⭐ Sizga berilgan baholar:', ''];
      ratings.forEach((r, i) => {
        const name = [r.fromUser.firstName, r.fromUser.lastName].filter(Boolean).join(' ') || 'Noma\'lum';
        lines.push(`${i + 1}. ⭐${r.score}/5 — ${name}${r.comment ? `: "${r.comment}"` : ''}`);
      });
      await ctx.reply(lines.join('\n'));
    }));

    this.bot.action('profile_driver', safe('profile_driver', async (ctx) => {
      const telegramId = String(ctx.from.id);
      const profile = await this.profileService.getDriverProfile(telegramId);
      await ctx.reply(this.profileService.formatDriverProfile(profile), Markup.inlineKeyboard([
        [Markup.button.callback('🚗 Mashina tahrirlash', 'dp_edit_car')],
        [Markup.button.callback('🔧 Qulayliklar', 'dp_edit_features')],
        [Markup.button.callback('🛤️ Yo\'nalishlar', 'dp_edit_routes')],
        [Markup.button.callback('📷 Mashina rasmi', 'dp_edit_photo')],
        [Markup.button.callback('📝 Tavsif', 'dp_edit_desc')],
        [Markup.button.callback('🔴 Hozir yurayapman', 'dp_toggle_urgent')],
        [Markup.button.callback('🔙 Orqaga', 'back_to_profile')],
      ]));
    }));

    this.bot.action('profile_passenger', safe('profile_passenger', async (ctx) => {
      const telegramId = String(ctx.from.id);
      const profile = await this.profileService.getPassengerProfile(telegramId);
      await ctx.reply(this.profileService.formatPassengerProfile(profile), Markup.inlineKeyboard([
        [Markup.button.callback('🚗 Afzal mashina', 'pp_edit_car')],
        [Markup.button.callback('🧳 Ehtiyojlar', 'pp_edit_needs')],
        [Markup.button.callback('🛤️ Yo\'nalishlar', 'pp_edit_routes')],
        [Markup.button.callback('📝 Tavsif', 'pp_edit_desc')],
        [Markup.button.callback('🔴 Hozir ketmoqdaman', 'pp_toggle_urgent')],
        [Markup.button.callback('🔙 Orqaga', 'back_to_profile')],
      ]));
    }));

    this.bot.action('back_to_profile', safe('back_to_profile', async (ctx) => {
      await this.commandHandler.profile(ctx);
    }));

    this.bot.action('dp_edit_car', safe('dp_edit_car', async (ctx) => {
      const rows: any[][] = [];
      for (let i = 0; i < CARS.length; i += 3) {
        rows.push(CARS.slice(i, i + 3).map(c =>
          Markup.button.callback(c, `dp_set_car_${encodeURIComponent(c)}`)
        ));
      }
      await ctx.reply('🚗 Mashinangizni tanlang:', Markup.inlineKeyboard(rows));
    }));

    this.bot.action(/dp_set_car_(.+)/, safe('dp_set_car', async (ctx) => {
      const car = decodeURIComponent(ctx.match[1]);
      const telegramId = String(ctx.from.id);
      const existing = await this.profileService.getDriverProfile(telegramId);
      await this.profileService.upsertDriverProfile(telegramId, { carModel: car, maxPassengers: existing?.maxPassengers ?? 4 });
      await ctx.reply(`✅ Mashina: ${car} o'zgartirildi!`);
    }));

    this.bot.action('dp_edit_features', safe('dp_edit_features', async (ctx) => {
      const telegramId = String(ctx.from.id);
      const profile = await this.profileService.getDriverProfile(telegramId);
      await ctx.reply('🔧 Qulayliklarni tanlang:', Markup.inlineKeyboard([
        [
          Markup.button.callback(`${profile?.hasAc ? '✅' : '❌'} ❄️ Konditsioner`, 'dp_toggle_ac'),
          Markup.button.callback(`${profile?.hasComfort ? '✅' : '❌'} 🛋️ Komfort`, 'dp_toggle_comfort'),
        ],
        [
          Markup.button.callback(`${profile?.hasBagaj ? '✅' : '❌'} 🧳 Bagaj`, 'dp_toggle_bagaj'),
          Markup.button.callback(`${profile?.hasTomBagaj ? '✅' : '❌'} 📦 Tom bagaji`, 'dp_toggle_tombagaj'),
        ],
        [
          Markup.button.callback(`${profile?.hasTinting ? '✅' : '❌'} 🌑 Tanirovka`, 'dp_toggle_tint'),
          Markup.button.callback('✅ Tayyor', 'profile_driver'),
        ],
      ]));
    }));

    this.bot.action('dp_toggle_ac', safe('dp_toggle_ac', async (ctx) => {
      const telegramId = String(ctx.from.id);
      const profile = await this.profileService.getDriverProfile(telegramId);
      await this.profileService.upsertDriverProfile(telegramId, { hasAc: !profile?.hasAc });
      const updated = await this.profileService.getDriverProfile(telegramId);
      const ac = updated?.hasAc ? '[ON]' : '[OFF]';
      const comfort = updated?.hasComfort ? '[ON]' : '[OFF]';
      const bagaj = updated?.hasBagaj ? '[ON]' : '[OFF]';
      const tombagaj = updated?.hasTomBagaj ? '[ON]' : '[OFF]';
      const tint = updated?.hasTinting ? '[ON]' : '[OFF]';
      await ctx.reply('🔧 Qulayliklar:', Markup.inlineKeyboard([
        [Markup.button.callback(ac + ' Konditsioner', 'dp_toggle_ac'), Markup.button.callback(comfort + ' Komfort', 'dp_toggle_comfort')],
        [Markup.button.callback(bagaj + ' Bagaj', 'dp_toggle_bagaj'), Markup.button.callback(tombagaj + ' Tom bagaji', 'dp_toggle_tombagaj')],
        [Markup.button.callback(tint + ' Tanirovka', 'dp_toggle_tint'), Markup.button.callback('Tayyor', 'profile_driver')],
      ]));
    }));

    this.bot.action('dp_toggle_comfort', safe('dp_toggle_comfort', async (ctx) => {
      const telegramId = String(ctx.from.id);
      const profile = await this.profileService.getDriverProfile(telegramId);
      await this.profileService.upsertDriverProfile(telegramId, { hasComfort: !profile?.hasComfort });
      await ctx.answerCbQuery(profile?.hasComfort ? '❌ Komfort o\'chirildi' : '✅ Komfort yoqildi');
    }));

    this.bot.action('dp_toggle_bagaj', safe('dp_toggle_bagaj', async (ctx) => {
      const telegramId = String(ctx.from.id);
      const profile = await this.profileService.getDriverProfile(telegramId);
      await this.profileService.upsertDriverProfile(telegramId, { hasBagaj: !profile?.hasBagaj });
      await ctx.answerCbQuery(profile?.hasBagaj ? '❌ Bagaj o\'chirildi' : '✅ Bagaj yoqildi');
    }));

    this.bot.action('dp_toggle_tombagaj', safe('dp_toggle_tombagaj', async (ctx) => {
      const telegramId = String(ctx.from.id);
      const profile = await this.profileService.getDriverProfile(telegramId);
      await this.profileService.upsertDriverProfile(telegramId, { hasTomBagaj: !profile?.hasTomBagaj });
      await ctx.answerCbQuery(profile?.hasTomBagaj ? '❌ Tom bagaji o\'chirildi' : '✅ Tom bagaji yoqildi');
    }));

    this.bot.action('dp_toggle_tint', safe('dp_toggle_tint', async (ctx) => {
      const telegramId = String(ctx.from.id);
      const profile = await this.profileService.getDriverProfile(telegramId);
      await this.profileService.upsertDriverProfile(telegramId, { hasTinting: !profile?.hasTinting });
      await ctx.answerCbQuery(profile?.hasTinting ? '❌ Tanirovka o\'chirildi' : '✅ Tanirovka yoqildi');
    }));

    this.bot.action('dp_edit_routes', safe('dp_edit_routes', async (ctx) => {
      const telegramId = String(ctx.from.id);
      const routes = await this.profileService.getUserFrequentRoutes(telegramId);
      const profile = await this.profileService.getDriverProfile(telegramId);
      const text = routes.length > 0
        ? `🛤️ Tez-tez qatnaydigan yo'nalishlaringiz:\n${routes.map(r => `  • ${r.replace('->', ' → ')}`).join('\n')}\n\nHozirgi: ${profile?.mainRoutes ?? '—'}`
        : '🛤️ Hozircha ma\'lumot yo\'q. E\'lonlar yaratgan sari avtomatik to\'planadi.';
      await ctx.reply(text, Markup.inlineKeyboard([
        [Markup.button.callback('✏️ Qo\'lda kiritish', 'dp_set_routes_manual')],
        [Markup.button.callback('📋 Tez-tezlardan tanlash', 'dp_set_routes_frequent')],
        [Markup.button.callback('✅ Tayyor', 'profile_driver')],
      ]));
    }));

    this.bot.action('dp_set_routes_manual', safe('dp_set_routes_manual', async (ctx) => {
      await ctx.reply('🛤️ Yo\'nalishlaringizni kiriting (masalan: Toshkent-Samarqand, Buxoro-Namangan):');
      this.pendingPosts.set(String(ctx.from.id) + '_dp_routes', { type: 'driver', fromCity: '', toCity: '' });
    }));

    this.bot.action('dp_set_routes_frequent', safe('dp_set_routes_frequent', async (ctx) => {
      const telegramId = String(ctx.from.id);
      const routes = await this.profileService.getUserFrequentRoutes(telegramId);
      if (routes.length === 0) {
        await ctx.reply('⚠️ Hozircha tez-tez qatnaydigan yo\'nalishlar yo\'q.');
        return;
      }
      const routeStr = routes.map(r => r.replace('->', ' → ')).join(', ');
      await this.profileService.upsertDriverProfile(telegramId, { mainRoutes: routeStr });
      await ctx.reply('Yonallishlar saqlandi: ' + routeStr);
    }));

    this.bot.action('dp_edit_photo', safe('dp_edit_photo', async (ctx) => {
      await ctx.reply('📷 Mashina rasmingizni yuboring:');
    }));

    this.bot.action('dp_edit_desc', safe('dp_edit_desc', async (ctx) => {
      await ctx.reply('📝 O\'zingiz haqingizda qisqacha yozing (masalan: 5 yillik tajriba, tez va xavfsiz)');
    }));

    this.bot.action('dp_toggle_urgent', safe('dp_toggle_urgent', async (ctx) => {
      const telegramId = String(ctx.from.id);
      const profile = await this.profileService.getDriverProfile(telegramId);
      const newVal = !profile?.isUrgentNow;
      await this.profileService.upsertDriverProfile(telegramId, { isUrgentNow: newVal });
      await ctx.reply(newVal ? '🔴 Hozir yo\'nalishda yurayapman!' : '🟢 Normal holatga qaytildi.');
    }));

    this.bot.action('pp_edit_car', safe('pp_edit_car', async (ctx) => {
      const rows: any[][] = [];
      for (let i = 0; i < CARS.length; i += 3) {
        rows.push(CARS.slice(i, i + 3).map(c =>
          Markup.button.callback(c, `pp_set_car_${encodeURIComponent(c)}`)
        ));
      }
      await ctx.reply('🚗 Afzal mashinangizni tanlang:', Markup.inlineKeyboard(rows));
    }));

    this.bot.action(/pp_set_car_(.+)/, safe('pp_set_car', async (ctx) => {
      const car = decodeURIComponent(ctx.match[1]);
      const telegramId = String(ctx.from.id);
      await this.profileService.upsertPassengerProfile(telegramId, { preferredCar: car });
      await ctx.reply(`✅ Afzal mashina: ${car} saqlandi!`);
    }));

    this.bot.action('pp_edit_needs', safe('pp_edit_needs', async (ctx) => {
      const telegramId = String(ctx.from.id);
      const profile = await this.profileService.getPassengerProfile(telegramId);
      const luggage = profile?.needsLuggage ? '[ON]' : '[OFF]';
      const tombagaj = profile?.needsTomBagaj ? '[ON]' : '[OFF]';
      const ac = profile?.needsAc ? '[ON]' : '[OFF]';
      const smoking = profile?.isSmokingOk ? '[ON]' : '[OFF]';
      const pets = profile?.isPetsOk ? '[ON]' : '[OFF]';
      const music = profile?.isMusicOk ? '[ON]' : '[OFF]';
      await ctx.reply('🧳 Ehtiyojlaringizni tanlang:', Markup.inlineKeyboard([
        [
          Markup.button.callback(luggage + ' Bagaj', 'pp_toggle_luggage'),
          Markup.button.callback(tombagaj + ' Tom bagaji', 'pp_toggle_tombagaj'),
        ],
        [
          Markup.button.callback(ac + ' Konditsioner', 'pp_toggle_ac'),
          Markup.button.callback(smoking + ' Chekish', 'pp_toggle_smoking'),
        ],
        [
          Markup.button.callback(pets + ' Hayvonlar', 'pp_toggle_pets'),
          Markup.button.callback(music + ' Musiqa', 'pp_toggle_music'),
        ],
        [Markup.button.callback('Tayyor', 'profile_passenger')],
      ]));
    }));

    this.bot.action('pp_toggle_luggage', safe('pp_toggle_luggage', async (ctx) => {
      const telegramId = String(ctx.from.id);
      const p = await this.profileService.getPassengerProfile(telegramId);
      await this.profileService.upsertPassengerProfile(telegramId, { needsLuggage: !p?.needsLuggage });
      await ctx.answerCbQuery(!p?.needsLuggage ? '✅ Bagaj kerak' : '❌ Bagaj kerak emas');
    }));

    this.bot.action('pp_toggle_tombagaj', safe('pp_toggle_tombagaj', async (ctx) => {
      const telegramId = String(ctx.from.id);
      const p = await this.profileService.getPassengerProfile(telegramId);
      await this.profileService.upsertPassengerProfile(telegramId, { needsTomBagaj: !p?.needsTomBagaj });
      await ctx.answerCbQuery(!p?.needsTomBagaj ? '✅ Tom bagaji kerak' : '❌ Tom bagaji kerak emas');
    }));

    this.bot.action('pp_toggle_ac', safe('pp_toggle_ac', async (ctx) => {
      const telegramId = String(ctx.from.id);
      const p = await this.profileService.getPassengerProfile(telegramId);
      await this.profileService.upsertPassengerProfile(telegramId, { needsAc: !p?.needsAc });
      await ctx.answerCbQuery(!p?.needsAc ? '✅ Konditsioner kerak' : '❌ Konditsioner kerak emas');
    }));

    this.bot.action('pp_toggle_smoking', safe('pp_toggle_smoking', async (ctx) => {
      const telegramId = String(ctx.from.id);
      const p = await this.profileService.getPassengerProfile(telegramId);
      await this.profileService.upsertPassengerProfile(telegramId, { isSmokingOk: !p?.isSmokingOk });
      await ctx.answerCbQuery(!p?.isSmokingOk ? '✅ Chekish ruxsat' : '❌ Chekish ruxsat emas');
    }));

    this.bot.action('pp_toggle_pets', safe('pp_toggle_pets', async (ctx) => {
      const telegramId = String(ctx.from.id);
      const p = await this.profileService.getPassengerProfile(telegramId);
      await this.profileService.upsertPassengerProfile(telegramId, { isPetsOk: !p?.isPetsOk });
      await ctx.answerCbQuery(!p?.isPetsOk ? '✅ Hayvonlar ruxsat' : '❌ Hayvonlar ruxsat emas');
    }));

    this.bot.action('pp_toggle_music', safe('pp_toggle_music', async (ctx) => {
      const telegramId = String(ctx.from.id);
      const p = await this.profileService.getPassengerProfile(telegramId);
      await this.profileService.upsertPassengerProfile(telegramId, { isMusicOk: !p?.isMusicOk });
      await ctx.answerCbQuery(!p?.isMusicOk ? '✅ Musiqa ruxsat' : '❌ Musiqa ruxsat emas');
    }));

    this.bot.action('pp_edit_routes', safe('pp_edit_routes', async (ctx) => {
      const telegramId = String(ctx.from.id);
      const routes = await this.profileService.getUserFrequentRoutes(telegramId);
      const profile = await this.profileService.getPassengerProfile(telegramId);
      const routeLines = routes.length > 0
        ? routes.map((r: string) => '  • ' + r.replace('->', ' → ')).join('\n')
        : 'Hozircha malumot yoq';
      const hozirgi = profile?.mainRoutes ?? '—';
      const text = '🛤️ Tez-tez qatnaydigan:\n' + routeLines + '\n\nHozirgi: ' + hozirgi;
      await ctx.reply(text, Markup.inlineKeyboard([
        [Markup.button.callback('📋 Tez-tezlardan tanlash', 'pp_set_routes_frequent')],
        [Markup.button.callback('✅ Tayyor', 'profile_passenger')],
      ]));
    }));

    this.bot.action('pp_set_routes_frequent', safe('pp_set_routes_frequent', async (ctx) => {
      const telegramId = String(ctx.from.id);
      const routes = await this.profileService.getUserFrequentRoutes(telegramId);
      if (routes.length === 0) {
        await ctx.reply('⚠️ Hozircha tez-tez qatnaydigan yo\'nalishlar yo\'q.');
        return;
      }
      const routeStr = routes.map(r => r.replace('->', ' → ')).join(', ');
      await this.profileService.upsertPassengerProfile(telegramId, { mainRoutes: routeStr });
      await ctx.reply('Yonallishlar saqlandi: ' + routeStr);
    }));

    this.bot.action('pp_edit_desc', safe('pp_edit_desc', async (ctx) => {
      await ctx.reply('📝 O\'zingiz haqingizda qisqacha yozing:');
    }));

    this.bot.action('pp_toggle_urgent', safe('pp_toggle_urgent', async (ctx) => {
      const telegramId = String(ctx.from.id);
      const profile = await this.profileService.getPassengerProfile(telegramId);
      const newVal = !profile?.isUrgentNow;
      await this.profileService.upsertPassengerProfile(telegramId, { isUrgentNow: newVal });
      await ctx.reply(newVal ? '🔴 Hozir ketmoqdaman!' : '🟢 Normal holatga qaytildi.');
    }));

    this.bot.action(/^claim_seat_(\d+)$/, safe('claim_seat', async (ctx) => {
      const postId = Number(ctx.match[1]);
      const telegramId = String(ctx.from.id);

      const result = await this.bookingService.claimSeat(postId, telegramId);

      if (!result.success) {
        await ctx.reply(`❌ ${result.message}`);
        return;
      }

      await ctx.reply(`🎫 ${result.message}`);

      const passengerName = ctx.from.username
        ? `@${ctx.from.username}`
        : ctx.from.first_name || "Noma'lum";
      const passengerTelegramId = telegramId;

      if (result.driverTelegramId) {
        try {
          await this.bot.telegram.sendMessage(
            Number(result.driverTelegramId),
            `🎫 Yangi zakaz!\n\n` +
            `📍 ${result.fromCity} → ${result.toCity}\n` +
            `👤 Yo'lovchi: ${passengerName}\n` +
            `💺 ${result.remainingSeats} ta joy qoldi\n\n` +
            `📞 Bog'lanish: @${passengerTelegramId}`,
          );
          this.logger.log(`🎫 Driver ${result.driverTelegramId} ga zakaz xabari yuborildi`);
        } catch (e) {
          this.logger.error('Driver ga zakaz xabarini yuborishda xatolik:', e);
        }
      }

      if (result.isFull) {
        const booked = await this.bookingService.getBookedPassengers(postId);

        for (const b of booked) {
          if (b.passenger?.telegramId) {
            try {
              await this.bot.telegram.sendMessage(
                Number(b.passenger.telegramId),
                `🚗 Mashina to'ldi!\n\n📍 ${result.fromCity} → ${result.toCity}\n👤 Haydovchi: ${result.driverName}\n\nBarcha joylar band. Yo'lga tayyorlaning!`,
              );
            } catch {}
          }
        }

        if (result.driverTelegramId) {
          try {
            await this.bot.telegram.sendMessage(
              Number(result.driverTelegramId),
              `🚗 Mashina to'ldi!\n\n📍 ${result.fromCity} → ${result.toCity}\n👥 ${booked.length} ta yo'lovchi joy oldi.\n\nBarcha joylar band! Yo'lga tayyorlaning.`,
            );
          } catch {}
        }
      }
    }));
  }

  getBot(): Telegraf {
    return this.bot;
  }

  private async getUserIdFromCtx(ctx: any): Promise<number | null> {
    const telegramId = String(ctx.from.id);
    const user = await this.userService.findByTelegramId(telegramId);
    if (!user) {
      await ctx.reply('⚠️ Avval /start buyrug\'ini yuboring.');
      return null;
    }
    return user.id;
  }

  private async notifyExpiredPosts(expiredPosts: TaxiPost[]) {
    for (const post of expiredPosts) {
      try {
        const telegramId = Number(post.userId);
        if (!telegramId || isNaN(telegramId)) continue;

        const typeName = post.type === 'driver' ? 'Haydovchi' : "Yo'lovchi";
        const route = post.fromCity && post.toCity
          ? `${post.fromCity} → ${post.toCity}`
          : post.fromCity || post.toCity || "noma'lum";

        await this.bot.telegram.sendMessage(
          telegramId,
          `⏰ E'lon muddati tugadi!\n\n` +
          `📍 ${typeName} e'loni: ${route}\n` +
          `📅 Yaratilgan: ${new Date(post.createdAt).toLocaleString('uz-UZ')}\n` +
          `⏰ Ketish vaqti: ${post.departureTime ? new Date(post.departureTime).toLocaleString('uz-UZ') : "ko'rsatilmagan"}\n\n` +
          `E'lon avtomatik o'chirildi. Yangi e'lon yaratish uchun /start buyrug'ini yuboring.`,
        );

        this.logger.log(`⏰ Expiry notification yuborildi: ${telegramId} (post #${post.id})`);
      } catch (error) {
        this.logger.error(`Expiry notification failed for post ${post.id}:`, error);
      }
    }
  }
}
