import { Injectable, Logger } from "@nestjs/common";
import { PostsService } from "../../posts/posts.service";
import { SearchService } from "../../search/search.service";
import { UserService } from "../../user/user.service";
import { FavoritesService } from "../../favorites/favorites.service";
import { NotificationService } from "../../notification/notification.service";
import { RatingService } from "../../rating/rating.service";
import { I18nService } from "../../i18n/i18n.service";
import { AdminService } from "../../admin/admin.service";
import { DriverService } from "../../driver/driver.service";
import { LocationService } from "../../location/location.service";
import { PriceService } from "../../price/price.service";
import { SpamService } from "../../spam/spam.service";
import { VerificationService } from "../../verification/verification.service";
import { GroupService } from "../../group/group.service";
import { BookingService } from "../../booking/booking.service";
import { AdvertisementService } from "../../advertisement/advertisement.service";
import { AiService } from "../../ai/ai.service";
import { Markup } from "telegraf";
import { formatPhoneDisplay, formatPhoneLink } from "../../common/phone.util";
import { CITIES } from "../../common/cities";
import { CARS } from "../../common/cars";

@Injectable()
export class CommandHandler {
  private readonly logger = new Logger(CommandHandler.name);

  constructor(
    private readonly posts: PostsService,
    private readonly searchService: SearchService,
    private readonly userService: UserService,
    private readonly favoritesService: FavoritesService,
    private readonly notificationService: NotificationService,
    private readonly ratingService: RatingService,
    private readonly i18n: I18nService,
    private readonly adminService: AdminService,
    private readonly driverService: DriverService,
    private readonly locationService: LocationService,
    private readonly priceService: PriceService,
    private readonly spamService: SpamService,
    private readonly verificationService: VerificationService,
    private readonly groupService: GroupService,
    private readonly bookingService: BookingService,
    private readonly adService: AdvertisementService,
    private readonly aiService: AiService,
  ) {}

  private getMainKeyboard(locale: string, isAdmin: boolean = false) {
    const rows: string[][] = [
      ['🔍 Qidirish', '📊 Statistika'],
      ['🚖 Haydovchilar', '🧍 Yo\'lovchilar'],
      ['📝 E\'lon yaratish', '🎫 Bron qilish'],
      ['👤 Profil', '🔔 Xabarlar'],
      ['⭐ Sevimlilar', '💰 Narx'],
      ['📢 Reklamalar', '🟢 Onlayn'],
      ['ℹ️ Yordam'],
    ];

    if (isAdmin) {
      rows.push(['👑 Admin Panel']);
    }

    return Markup.keyboard(rows).resize();
  }

  async start(ctx: any) {
    const user = ctx.from;
    const telegramId = String(user.id);
    await this.userService.findOrCreate({
      telegramId,
      username: user.username,
      firstName: user.first_name,
      lastName: user.last_name,
      languageCode: user.language_code,
    });

    const isGroup = ctx.chat.type === 'group' || ctx.chat.type === 'supergroup';

    if (isGroup) {
      await ctx.reply(this.i18n.t('', 'welcome_group'));
      return;
    }

    const isAdmin = this.adminService.isAdmin(telegramId);

    await ctx.reply(
      `${this.i18n.t('', 'welcome')}\n\nMen sizga taksi topishda yordam beraman.\n\nFoydalanish:\nMashina Toshkent Samarqand 998901234567\n\nYoki tugmalardan foydalaning:`,
      this.getMainKeyboard('uz', isAdmin),
    );
  }

  async stats(ctx: any) {
    const today = await this.posts.totalToday();
    const drivers = await this.posts.totalDrivers();
    const passengers = await this.posts.totalPassengers();
    const onlineDrivers = this.driverService.getOnlineCount();
    const aiStatus = this.aiService.getProviderStatus();

    const lines = [
      '📊 TaxiHub AI Statistika',
      '',
      `📅 Bugun: ${today} ta e'lon`,
      '',
      `🚖 Haydovchilar: ${drivers}`,
      `🧍 Yo'lovchilar: ${passengers}`,
      `📈 Jami: ${drivers + passengers}`,
      '',
      `🟢 Onlayn haydovchilar: ${onlineDrivers}`,
      '',
      '🤖 AI Providerlar:',
      ...aiStatus.map(s => `   ${s}`),
    ];

    await ctx.reply(lines.join('\n'));
  }

  async driver(ctx: any) {
    const args = ctx.message.text.split(/\s+/).slice(1);
    const from = args[0];
    const to = args[1];

    const results = await this.searchService.drivers(from, to);
    await this.replyResults(ctx, results, 'driver');
  }

  async passenger(ctx: any) {
    const args = ctx.message.text.split(/\s+/).slice(1);
    const from = args[0];
    const to = args[1];

    const results = await this.searchService.passengers(from, to);
    await this.replyResults(ctx, results, 'passenger');
  }

  async search(ctx: any) {
    const text = ctx.message?.text ?? '';
    if (text.startsWith('/') || text.includes('→')) {
      const args = text.split(/\s+/).slice(1);
      const from = args[0];
      const to = args[1];

      if (from && to) {
        const [drivers, passengers] = await Promise.all([
          this.searchService.drivers(from, to),
          this.searchService.passengers(from, to),
        ]);

        const distance = this.locationService.getDistance(from, to);
        const priceEstimate = await this.priceService.estimatePrice(from, to);

        const lines = [
          `🔍 ${from} → ${to}`,
          '',
          `🚖 Haydovchilar: ${drivers.length}`,
          `🧍 Yo'lovchilar: ${passengers.length}`,
        ];

        if (distance) {
          lines.push(`📏 Masofa: ${this.locationService.formatDistance(distance)}`);
        }

        if (priceEstimate) {
          lines.push(`💰 Taxminiy narx: ${this.priceService.formatPrice(priceEstimate.estimatedPrice)}`);
        }

        if (drivers.length > 0) {
          lines.push('', '━━━ 🚖 HAYDOVCHILAR ━━━');
          drivers.slice(0, 5).forEach((item, i) => {
            const name = item.user ? [item.user.firstName, item.user.lastName].filter(Boolean).join(' ') : '';
            const nick = item.user?.username ? `@${item.user.username}` : '';
            const phone = item.phone ?? item.user?.phone ?? '';
            const phoneDisplay = phone ? formatPhoneDisplay(phone) : '';
            lines.push(`🔹 ${i + 1}. ${name || nick || 'Noma\'lum'}`);
            if (phoneDisplay) lines.push(`   📞 <a href="tel:+998${phone}">${phoneDisplay}</a> | 🚗 ${item.car ?? '-'}`);
          });
        }

        if (passengers.length > 0) {
          lines.push('', '━━━ 🧍 YO\'LOVCHILAR ━━━');
          passengers.slice(0, 5).forEach((item, i) => {
            const name = item.user ? [item.user.firstName, item.user.lastName].filter(Boolean).join(' ') : '';
            const nick = item.user?.username ? `@${item.user.username}` : '';
            const phone = item.phone ?? item.user?.phone ?? '';
            const phoneDisplay = phone ? formatPhoneDisplay(phone) : '';
            lines.push(`🔹 ${i + 1}. ${name || nick || 'Noma\'lum'}`);
            if (phoneDisplay) lines.push(`   📞 <a href="tel:+998${phone}">${phoneDisplay}</a>`);
          });
        }

        const buttons: ReturnType<typeof Markup.button.callback>[] = [];
        if (drivers.length > 0) {
          buttons.push(Markup.button.callback(`🚖 Haydovchilar (${drivers.length})`, `view_drivers_${from}_${to}`));
        }
        if (passengers.length > 0) {
          buttons.push(Markup.button.callback(`🧍 Yo'lovchilar (${passengers.length})`, `view_passengers_${from}_${to}`));
        }

        if (buttons.length > 0) {
          await ctx.reply(lines.join('\n'), Markup.inlineKeyboard([buttons]));
        } else {
          await ctx.reply(lines.join('\n'));
        }
        return;
      }
    }

    await ctx.reply(
      '🔍 Qidirish\n\nYo\'nalishni kiriting:\n/search [from] [to]\nMisol: /search Toshkent Samarqand',
    );
  }

  async profile(ctx: any) {
    const userId = String(ctx.from.id);
    const profile = await this.userService.getProfile(userId);

    if (!profile) {
      await ctx.reply('⚠️ Profilingiz topilmadi. /start buyrug\'ini yuboring.');
      return;
    }

    const stars = profile.avgRating > 0 ? '⭐'.repeat(Math.round(profile.avgRating)) : 'Hali baho yo\'q';
    const isVerified = await this.verificationService.getVerificationStatus(profile.id);
    const driverStatus = this.driverService.getStatus(userId);

    const lines = [
      `👤 ${profile.firstName ?? ''} ${profile.lastName ?? ''}`.trim(),
      profile.username ? `@${profile.username}` : '',
      '',
      `🆔 ID: ${profile.telegramId}`,
      `📱 Rol: ${profile.role === 'driver' ? '🚖 Haydovchi' : profile.role === 'admin' ? '👑 Admin' : '👤 Foydalanuvchi'}`,
      `📋 Holat: ${this.verificationService.formatVerificationStatus(isVerified)}`,
      `🟢 Status: ${driverStatus?.isOnline ? 'Onlayn' : 'Oflayn'}`,
      '',
      `📝 E'lonlar: ${profile.postCount}`,
      `⭐ Baholar: ${profile.avgRating}/5 (${profile.ratingCount} ta)`,
      `⭐ ${stars}`,
      `💾 Sevimlilar: ${profile.favoriteCount}`,
      '',
      `📅 Ro'yxatdan o'tgan: ${profile.createdAt.toLocaleDateString('uz-UZ')}`,
    ];

    await ctx.reply(lines.join('\n'), Markup.inlineKeyboard([
      [Markup.button.callback('🚖 Haydovchi profili', 'profile_driver')],
      [Markup.button.callback('🧍 Yo\'lovchi profili', 'profile_passenger')],
      [Markup.button.callback('📝 E\'lonlarim', 'my_posts')],
      [Markup.button.callback('⭐ Baholarim', 'my_ratings')],
      [Markup.button.callback('🟢 Onlayn/Offline', 'toggle_online')],
      [Markup.button.callback('✅ Tasdiqlash', 'verify')],
    ]));
  }

  async notifications(ctx: any) {
    const userId = await this.getUserId(ctx);
    if (!userId) return;

    const text = await this.notificationService.formatUnreadNotifications(userId);
    await ctx.reply(text, Markup.inlineKeyboard([
      [Markup.button.callback('✅ Hammasini o\'qilgan qilish', 'mark_all_read')],
    ]));
  }

  async favorites(ctx: any) {
    const userId = await this.getUserId(ctx);
    if (!userId) return;

    const text = await this.favoritesService.formatFavorites(userId);
    await ctx.reply(text);
  }

  async favorite(ctx: any) {
    const userId = await this.getUserId(ctx);
    if (!userId) return;

    const args = ctx.message.text.split(/\s+/).slice(1);
    const from = args[0];
    const to = args[1];

    if (!from || !to) {
      await ctx.reply(this.i18n.t('', 'favorite_hint'));
      return;
    }

    const result = await this.favoritesService.toggle(userId, from, to);

    if (result.action === 'added') {
      await ctx.reply(`⭐ ${from} → ${to} sevimlilarga qo'shildi!`);
    } else {
      await ctx.reply(`🗑️ ${from} → ${to} sevimlilardan o'chirildi.`);
    }
  }

  async help(ctx: any) {
    const isGroup = ctx.chat.type === 'group' || ctx.chat.type === 'supergroup';

    if (isGroup) {
      await ctx.reply(
        `🚕 TaxiHub AI — Yordam\n\n` +
        `Bu bot taxi xizmatlari bilan bog'liq xabarlarni tahlil qiladi.\n\n` +
        `Buyruqlar:\n` +
        `/search [from] [to] — qidirish\n` +
        `/stats — statistika\n` +
        `/help — yordam`,
      );
      return;
    }

    await ctx.reply(
      `🚕 TaxiHub AI — Yordam\n\n` +
      `📝 E'lon yozish:\n` +
      `Mashina Toshkent Samarqand 998901234567\n\n` +
      `🔍 Buyruqlar:\n` +
      `/search [from] [to] — qidirish\n` +
      `/driver [from] [to] — haydovchilar\n` +
      `/passenger [from] [to] — yo'lovchilar\n` +
      `/stats — statistika\n` +
      `/profile — profil\n` +
      `/favorite [from] [to] — sevimli yo'nalish\n` +
      `/notifications — xabarlar\n` +
      `/rate @username [1-5] — baho berish\n` +
      `/price [from] [to] — narx hisoblash\n` +
      `/online — onlayn holat\n` +
      `/language — til tanlash\n\n` +
      `💡 Maslahat: Shahar nomlarini yozing, bot avtomatik aniqlaydi!`,
    );
  }

  async rate(ctx: any) {
    const args = ctx.message.text.split(/\s+/).slice(1);
    const targetUsername = args[0];
    const score = parseInt(args[1]);

    if (!targetUsername || !score) {
      await ctx.reply(this.i18n.t('', 'rate_hint'));
      return;
    }

    if (score < 1 || score > 5) {
      await ctx.reply('❌ Baho 1 dan 5 gacha bo\'lishi kerak.');
      return;
    }

    await ctx.reply(
      `⭐ ${targetUsername} ga ${score} baho berish so'raldi.\n` +
      `Bu funksiya tez orada ishga tushadi.`,
    );
  }

  async language(ctx: any) {
    await ctx.reply(
      '🌐 Tilni tanlang:',
      Markup.inlineKeyboard([
        [
          Markup.button.callback('🇺🇿 O\'zbek', 'lang_uz'),
          Markup.button.callback('🇷🇺 Русский', 'lang_ru'),
          Markup.button.callback('🇬🇧 English', 'lang_en'),
        ],
      ]),
    );
  }

  async price(ctx: any) {
    const text = ctx.message?.text ?? '';
    const isKeyboard = !text.startsWith('/') && !text.includes('→');

    if (isKeyboard) {
      await ctx.reply('💰 Narx hisoblash\n\nYo\'nalishni kiriting:\n/price [from] [to]\nMisol: /price Toshkent Samarqand');
      return;
    }

    const args = text.split(/\s+/).slice(1);
    const from = args[0];
    const to = args[1];

    if (!from || !to) {
      await ctx.reply('💰 Narx hisoblash\n\nFoydalanish: /price [from] [to]\nMisol: /price Toshkent Samarqand');
      return;
    }

    const estimate = await this.priceService.estimatePrice(from, to);

    if (!estimate) {
      await ctx.reply('❌ Narxni hisoblab bo\'lmadi. Shahar nomlarini tekshiring.');
      return;
    }

    const reply = await this.priceService.formatEstimate(estimate);
    await ctx.reply(reply);
  }

  async online(ctx: any) {
    const userId = String(ctx.from.id);
    const status = this.driverService.getStatus(userId);

    if (status?.isOnline) {
      this.driverService.setOffline(userId);
      await ctx.reply('🔴 Siz oflayn holatga o\'tdingiz.');
    } else {
      const text = ctx.message?.text ?? '';
      const isKeyboard = !text.startsWith('/');
      const city = isKeyboard ? undefined : text.split(/\s+/).slice(1)[0];
      this.driverService.setOnline(userId, city);
      await ctx.reply(`🟢 Siz onlayn holatga o'tdingiz${city ? ` (${city})` : ''}.`);
    }
  }

  async admin(ctx: any) {
    const telegramId = String(ctx.from.id);

    if (!this.adminService.isAdmin(telegramId)) {
      await ctx.reply(this.i18n.t('', 'admin_only'));
      return;
    }

    const dashboard = await this.adminService.getDashboard();
    const groupCount = await this.groupService.getActiveCount();
    const groupStats = await this.groupService.getTotalMessages();

    const lines = [
      '👑 Admin Panel — TaxiHub AI',
      '',
      '📊 Umumiy statistika:',
      `   👥 Foydalanuvchilar: ${dashboard.totalUsers}`,
      `   📝 E'lonlar: ${dashboard.totalPosts} (${dashboard.activePosts} faol)`,
      `   🚖 Haydovchilar: ${dashboard.totalDrivers}`,
      `   🧍 Yo'lovchilar: ${dashboard.totalPassengers}`,
      `   📅 Bugun: ${dashboard.todayPosts}`,
      '',
      '🌐 Guruhlar:',
      `   📋 Faol guruhlar: ${groupCount}`,
      `   💬 Jami xabarlar: ${groupStats.totalMessages}`,
      `   🚕 Taxi xabarlar: ${groupStats.totalTaxi}`,
      '',
      '🛡️ Spam himoya:',
      `   🚫 Bloklangan: ${dashboard.spamStats.blocked}`,
      `   ⚠️ Ogohlantirilgan: ${dashboard.spamStats.warned}`,
    ];

    await ctx.reply(lines.join('\n'), Markup.inlineKeyboard([
      [
        Markup.button.callback('🗑️ Tozalash', 'admin_clean'),
        Markup.button.callback('📢 Reklama', 'admin_broadcast'),
      ],
      [
        Markup.button.callback('👥 Foydalanuvchilar', 'admin_users'),
        Markup.button.callback('🌐 Guruhlar', 'admin_groups'),
      ],
      [
        Markup.button.callback('📊 Batafsil', 'admin_stats'),
        Markup.button.callback('🎫 Bronlar', 'admin_bookings'),
      ],
      [
        Markup.button.callback('🚫 Bloklanganlar', 'admin_blocked'),
        Markup.button.callback('✅ Tasdiqlanmaganlar', 'admin_unverified'),
      ],
      [
        Markup.button.callback('📊 Yo\'nalishlar', 'admin_routes'),
        Markup.button.callback('📚 AI O\'rganish', 'admin_learning'),
      ],
    ]));
  }

  async book(ctx: any) {
    const userId = await this.getUserId(ctx);
    if (!userId) return;

    await ctx.reply(
      '🎫 Bron qilish\n\nQaysi turdagi bron kerak?',
      Markup.inlineKeyboard([
        [Markup.button.callback('🧍 Yo\'lovchi sifatida bron qilish', 'book_as_passenger')],
        [Markup.button.callback('🚖 Haydovchi sifatida bron qilish', 'book_as_driver')],
        [Markup.button.callback('📋 Mening bronlarim', 'my_bookings_list')],
      ]),
    );
  }

  async bookAsPassenger(ctx: any) {
    const userId = await this.getUserId(ctx);
    if (!userId) return;

    await ctx.reply(
      '🧍 Yo\'lovchi broni\n\nQayerdan ketasiz?\n\nViloyatni tanlang yoki shahar nomini yozing:',
      Markup.inlineKeyboard([
        [
          Markup.button.callback('🏙 Andijon vil.', 'bp_region_Andijon'),
          Markup.button.callback('🏙 Farg\'ona vil.', 'bp_region_Farg\'ona'),
        ],
        [
          Markup.button.callback('🏙 Namangan vil.', 'bp_region_Namangan'),
          Markup.button.callback('🏙 Toshkent', 'bp_from_Toshkent'),
        ],
        [
          Markup.button.callback('🏙 Samarqand', 'bp_from_Samarqand'),
          Markup.button.callback('🏙 Buxoro', 'bp_from_Buxoro'),
        ],
        [
          Markup.button.callback('🏙 Qarshi', 'bp_from_Qarshi'),
          Markup.button.callback('🏙 Xiva', 'bp_from_Xiva'),
        ],
        [
          Markup.button.callback('🏙 Nukus', 'bp_from_Nukus'),
          Markup.button.callback('🏙 Termiz', 'bp_from_Termiz'),
        ],
        [Markup.button.callback('✏️ Boshqa shahar (yozing)', 'bp_custom_from')],
        [Markup.button.callback('🔙 Orqaga', 'back_to_book')],
      ]),
    );
  }

  async bookAsDriver(ctx: any) {
    const userId = await this.getUserId(ctx);
    if (!userId) return;

    await ctx.reply(
      '🚖 Haydovchi broni\n\nQayerga borasiz?\n\nViloyatni tanlang yoki shahar nomini yozing:',
      Markup.inlineKeyboard([
        [
          Markup.button.callback('🏙 Andijon vil.', 'bd_region_Andijon'),
          Markup.button.callback('🏙 Farg\'ona vil.', 'bd_region_Farg\'ona'),
        ],
        [
          Markup.button.callback('🏙 Namangan vil.', 'bd_region_Namangan'),
          Markup.button.callback('🏙 Toshkent', 'bd_to_Toshkent'),
        ],
        [
          Markup.button.callback('🏙 Samarqand', 'bd_to_Samarqand'),
          Markup.button.callback('🏙 Buxoro', 'bd_to_Buxoro'),
        ],
        [
          Markup.button.callback('🏙 Qarshi', 'bd_to_Qarshi'),
          Markup.button.callback('🏙 Xiva', 'bd_to_Xiva'),
        ],
        [
          Markup.button.callback('🏙 Nukus', 'bd_to_Nukus'),
          Markup.button.callback('🏙 Termiz', 'bd_to_Termiz'),
        ],
        [Markup.button.callback('✏️ Boshqa shahar (yozing)', 'bd_custom_to')],
        [Markup.button.callback('🔙 Orqaga', 'back_to_book')],
      ]),
    );
  }

  async createPost(ctx: any) {
    const userId = await this.getUserId(ctx);
    if (!userId) return;

    await ctx.reply(
      '📝 E\'lon yaratish\n\nQaysi turdagi e\'lon?',
      Markup.inlineKeyboard([
        [Markup.button.callback('🚖 Haydovchi e\'loni yaratish', 'create_driver_post')],
        [Markup.button.callback('🧍 Yo\'lovchi e\'loni yaratish', 'create_passenger_post')],
        [Markup.button.callback('🔙 Orqaga', 'back_to_main')],
      ]),
    );
  }

  async createDriverPost(ctx: any) {
    const rows: any[][] = [];
    for (let i = 0; i < CARS.length; i += 3) {
      rows.push(CARS.slice(i, i + 3).map(c =>
        Markup.button.callback(c, `dp_car_${c}`)
      ));
    }
    rows.push([Markup.button.callback('🔙 Orqaga', 'back_to_create')]);
    await ctx.reply(
      '🚖 Haydovchi e\'loni\n\nMashina turini tanlang:',
      Markup.inlineKeyboard(rows),
    );
  }

  async createPassengerPost(ctx: any) {
    const rows: any[][] = [];
    for (let i = 0; i < CITIES.length; i += 3) {
      rows.push(CITIES.slice(i, i + 3).map(c =>
        Markup.button.callback(c, `pp_from_${c}`)
      ));
    }
    rows.push([Markup.button.callback('🔙 Orqaga', 'back_to_create')]);
    await ctx.reply(
      '🧍 Yo\'lovchi e\'loni\n\nQayerdan ketasiz?',
      Markup.inlineKeyboard(rows),
    );
  }

  async ads(ctx: any) {
    const userId = await this.getUserId(ctx);
    if (!userId) return;

    const activeAds = await this.adService.getActiveAds();
    const myAds = await this.adService.getUserAds(userId);

    const lines = [
      '📢 Reklama platformasi',
      '',
      `📋 Faol reklamalar: ${activeAds.length}`,
      `📝 Mening reklamalarim: ${myAds.length}`,
    ];

    if (activeAds.length > 0) {
      lines.push('', '--- Faol reklamalar ---');
      activeAds.slice(0, 3).forEach((ad, i) => {
        lines.push(`${i + 1}. ${ad.title} (${ad.views} ko'rish)`);
      });
    }

    await ctx.reply(lines.join('\n'), Markup.inlineKeyboard([
      [
        Markup.button.callback('➕ Reklama qo\'shish', 'create_new_ad'),
        Markup.button.callback('📝 Mening reklamalarim', 'my_ads_list'),
      ],
      [Markup.button.callback('🔙 Orqaga', 'back_to_main')],
    ]));
  }

  async myBookings(ctx: any) {
    const userId = await this.getUserId(ctx);
    if (!userId) return;

    const asPassenger = await this.bookingService.findByPassenger(userId);
    const asDriver = await this.bookingService.findByDriver(userId);
    const stats = await this.bookingService.getStats(userId);

    const statusIcons: Record<string, string> = {
      searching: '🔍 Qidirilmoqda',
      pending: '⏳ Kutmoqda',
      accepted: '✅ Qabul qilindi',
      confirmed: '✔️ Tasdiqlangan',
      completed: '🏁 Tugallangan',
      cancelled: '❌ Bekor qilingan',
    };

    const lines = [
      '🎫 Mening bronlarim',
      '',
      `🧍 Yo'lovchi sifatida: ${stats.asPassenger} ta`,
      `🚖 Haydovchi sifatida: ${stats.asDriver} ta`,
      `✅ Tugallangan: ${stats.completed} ta`,
    ];

    const buttons: any[] = [];

    if (asPassenger.length > 0) {
      lines.push('', '--- Yo\'lovchi bronlari ---');
      asPassenger.slice(0, 5).forEach((b, i) => {
        const st = statusIcons[b.status] ?? b.status;
        lines.push(`${i + 1}. ${b.fromCity} → ${b.toCity} — ${st}`);
        if (b.status === 'confirmed' || b.status === 'accepted') {
          buttons.push([Markup.button.callback(
            `🏁 Tugallash — ${b.fromCity}→${b.toCity}`,
            `complete_booking_${b.id}`,
          )]);
          buttons.push([Markup.button.callback(
            `❌ Bekor qilish — ${b.fromCity}→${b.toCity}`,
            `cancel_booking_${b.id}`,
          )]);
        }
      });
    }

    if (asDriver.length > 0) {
      lines.push('', '--- Haydovchi bronlari ---');
      asDriver.slice(0, 5).forEach((b, i) => {
        const st = statusIcons[b.status] ?? b.status;
        lines.push(`${i + 1}. ${b.fromCity} → ${b.toCity} — ${st}`);
        if (b.status === 'pending') {
          buttons.push([Markup.button.callback(
            `✅ Qabul qilish — ${b.fromCity}→${b.toCity}`,
            `accept_booking_${b.id}`,
          )]);
          buttons.push([Markup.button.callback(
            `❌ Rad etish — ${b.fromCity}→${b.toCity}`,
            `cancel_booking_${b.id}`,
          )]);
        }
        if (b.status === 'confirmed' || b.status === 'accepted') {
          buttons.push([Markup.button.callback(
            `🏁 Tugallash — ${b.fromCity}→${b.toCity}`,
            `complete_booking_${b.id}`,
          )]);
        }
      });
    }

    buttons.push([Markup.button.callback('🧍 Yangi bron', 'book_as_passenger')]);
    buttons.push([Markup.button.callback('🚖 Yangi bron', 'book_as_driver')]);
    buttons.push([Markup.button.callback('🔙 Orqaga', 'back_to_main')]);

    await ctx.reply(lines.join('\n'), Markup.inlineKeyboard(buttons));
  }

  private async replyResults(ctx: any, results: any[], type: 'driver' | 'passenger') {
    if (!results.length) {
      await ctx.reply(`😕 Hech qanday ${type === 'driver' ? 'haydovchi' : 'yo\'lovchi'} topilmadi.`);
      return;
    }

    const label = type === 'driver' ? '🚖 Haydovchilar' : '🧍 Yo\'lovchilar';
    const lines = [`🚕 TaxiHub AI — ${label}`, ''];

    results.slice(0, 10).forEach((item, i) => {
      const userName = item.user
        ? [item.user.firstName, item.user.lastName].filter(Boolean).join(' ')
        : '';
      const userNick = item.user?.username ? `@${item.user.username}` : '';
      const phone = item.phone ?? item.user?.phone ?? '';
      const phoneDisplay = phone ? formatPhoneDisplay(phone) : '';
      const route = `${item.fromCity ?? '?'} → ${item.toCity ?? '?'}`;
      const car = item.car ?? '';
      const seats = item.seats ? ` | 💺 ${item.seats}` : '';
      const price = item.price ? ` | 💰 ${item.price.toLocaleString()} so'm` : '';
      const group = item.groupName ? ` | 📋 ${item.groupName}` : '';
      const date = new Date(item.createdAt).toLocaleDateString('uz-UZ');

      lines.push(`━━━━━━━━━━━━━━━━━`);
      lines.push(`🔹 ${i + 1}. ${userName || userNick || 'Noma\'lum'}`);
      if (userNick) lines.push(`   📱 Telegram: ${userNick}`);
      if (phoneDisplay) lines.push(`   📞 Tel: <a href="tel:+998${phone}">${phoneDisplay}</a>`);
      lines.push(`   📍 Yo'nalish: ${route}`);
      if (car) lines.push(`   🚗 Mashina: ${car}`);
      if (seats) lines.push(`   💺 Joylar: ${item.seats}`);
      if (price) lines.push(`   💰 Narx: ${item.price.toLocaleString()} so'm`);
      if (group) lines.push(`   📋 Guruh: ${item.groupName}`);
      lines.push(`   📅 Sana: ${date}`);
      if (item.text) {
        const shortText = item.text.length > 80 ? item.text.substring(0, 80) + '...' : item.text;
        lines.push(`   💬 Xabar: ${shortText}`);
      }
      lines.push('');
    });

    if (results.length > 10) {
      lines.push(`... va yana ${results.length - 10} ta natija`);
    }

    lines.push(`\n📞 Bog\'lanish uchun yuqoridagi telefon raqamlariga qo\'ng\'iroq qiling.`);

    await ctx.reply(lines.join('\n'));
  }

  private async getUserId(ctx: any): Promise<number | null> {
    const telegramId = String(ctx.from.id);
    const user = await this.userService.findByTelegramId(telegramId);
    if (!user) {
      await ctx.reply('⚠️ Avval /start buyrug\'ini yuboring.');
      return null;
    }
    return user.id;
  }
}
