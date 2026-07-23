import { Injectable, Logger } from "@nestjs/common";
import { ParserService } from "../../parser/parser.service";
import { PostsService } from "../../posts/posts.service";
import { MatchingService } from "../../matching/matching.service";
import { UserService } from "../../user/user.service";
import { NotificationService } from "../../notification/notification.service";
import { AiService } from "../../ai/ai.service";
import { LearningService } from "../../ai/learning.service";
import { LocalClassifier } from "../../ai/local-classifier";
import { SpamService } from "../../spam/spam.service";
import { DriverService } from "../../driver/driver.service";
import { GroupService } from "../../group/group.service";
import { FavoritesService } from "../../favorites/favorites.service";
import { SearchService } from "../../search/search.service";
import { formatPhoneDisplay } from "../../common/phone.util";
import { Markup } from "telegraf";
import { ProfileService } from "../../profile/profile.service";

@Injectable()
export class MessageHandler {
  private readonly logger = new Logger(MessageHandler.name);

  constructor(
    private readonly parser: ParserService,
    private readonly posts: PostsService,
    private readonly matching: MatchingService,
    private readonly userService: UserService,
    private readonly notificationService: NotificationService,
    private readonly aiService: AiService,
    private readonly learningService: LearningService,
    private readonly localClassifier: LocalClassifier,
    private readonly spamService: SpamService,
    private readonly driverService: DriverService,
    private readonly groupService: GroupService,
    private readonly favoritesService: FavoritesService,
    private readonly searchService: SearchService,
    private readonly profileService: ProfileService,
  ) {}

  async handle(ctx: any) {
    const telegramId = String(ctx.from.id);
    const chatId = String(ctx.chat.id);
    const isGroup = ctx.chat.type === 'group' || ctx.chat.type === 'supergroup';

    if ("photo" in ctx.message && !isGroup) {
      const photo = ctx.message.photo;
      if (photo && photo.length > 0) {
        const fileId = photo[photo.length - 1].file_id;
        await this.profileService.upsertDriverProfile(telegramId, { carPhoto: fileId });
        await ctx.reply('✅ Mashina rasmi saqlandi!', Markup.inlineKeyboard([
          [Markup.button.callback('🔙 Profilga qaytish', 'profile_driver')],
        ]));
        return;
      }
    }

    if (!("text" in ctx.message)) return;

    const text = ctx.message.text;
    const groupName = "title" in ctx.chat ? (ctx.chat as any).title : "";

    if (text.startsWith('/')) return;

    if (this.spamService.isBlocked(telegramId)) return;

    const spamCheck = this.spamService.checkSpam(telegramId, text);
    if (!spamCheck.allowed) {
      if (!isGroup) {
        await ctx.reply(spamCheck.reason ?? '⚠️ Xabar bloklandi.');
      }
      return;
    }
    if (spamCheck.reason && !isGroup) {
      await ctx.reply(spamCheck.reason);
    }

    if (this.spamService.isDuplicateMessage(telegramId, text)) return;

    if (isGroup) {
      await this.groupService.onBotAddedToGroup(
        chatId,
        groupName || 'Unknown',
        ctx.chat.type,
      );
    }

    if (isGroup && text.length < 10) return;

    let analysis;
    let usedLocal = false;

    const localResult = this.localClassifier.classifyWithFullAnalysis(text);
    if (localResult && localResult.confidence >= 0.8 && localResult.isTaxiRelated) {
      analysis = {
        isTaxiRelated: true,
        confidence: localResult.confidence,
        type: localResult.type,
        fromCity: localResult.fromCity,
        toCity: localResult.toCity,
        car: localResult.car,
        phone: localResult.phone,
        keywords: [],
        seats: null,
        price: null,
        sentiment: 'neutral' as const,
        entities: {},
        provider: 'local-ai',
        pickupCities: localResult.pickupCities,
      };
      usedLocal = true;
      this.logger.log(`🧠 Local AI: ${localResult.type} (${(localResult.confidence * 100).toFixed(0)}%) — ${localResult.method}`);
    } else if (isGroup) {
      try {
        analysis = await Promise.race([
          this.aiService.analyzeTaxiMessage(text),
          new Promise((_, reject) => setTimeout(() => reject(new Error('AI timeout')), 10000)),
        ]);
      } catch {
        const normalized = text.toLowerCase();
        const parsed = this.parser.analyze(text);
        const learned = this.learningService.getLearnedType(text);
        const quickCheck = this.aiService.quickCheck(normalized);
        const keywords: string[] = [];
        if (parsed.car) keywords.push(parsed.car);
        if (parsed.fromCity) keywords.push(parsed.fromCity);
        if (parsed.toCity) keywords.push(parsed.toCity);
        analysis = {
          isTaxiRelated: quickCheck,
          confidence: learned?.confidence ?? 0.5,
          type: learned?.type ?? parsed.type,
          fromCity: parsed.fromCity,
          toCity: parsed.toCity,
          car: parsed.car,
          phone: parsed.phone,
          keywords,
          seats: parsed.seats,
          price: null,
          sentiment: 'neutral' as const,
          entities: {},
          provider: 'regex-fallback',
          pickupCities: parsed.pickupCities,
        };
      }
    } else {
      analysis = await this.aiService.analyzeTaxiMessage(text);
    }

    if (!usedLocal) {
      const learned = this.learningService.getLearnedType(text);
      if (learned && learned.confidence > analysis.confidence) {
        analysis.type = learned.type;
        analysis.confidence = learned.confidence;
      }
    }

    await this.groupService.incrementMessageCount(chatId, analysis.isTaxiRelated);

    if (isGroup && !analysis.isTaxiRelated) {
      return;
    }

    if (isGroup && analysis.confidence < 0.3) {
      return;
    }

    this.logger.log(`📱 [${groupName}] ${analysis.type}: ${analysis.fromCity}→${analysis.toCity} (${analysis.keywords.join(',')})`);

    const user = await this.userService.findOrCreate({
      telegramId,
      username: ctx.from.username,
      firstName: ctx.from.first_name,
      lastName: ctx.from.last_name,
      languageCode: ctx.from.language_code,
    });

    const parsed = this.parser.analyze(text);

    const finalType = (analysis.type && analysis.confidence >= 0.6) ? analysis.type : parsed.type;
    const finalFromCity = analysis.fromCity ?? parsed.fromCity;
    const finalToCity = analysis.toCity ?? parsed.toCity;
    const finalCar = analysis.car ?? parsed.car;
    const finalPhone = analysis.phone ?? parsed.phone;

    // Add pickupCities from parser to analysis for match notifications
    if (parsed.pickupCities && parsed.pickupCities.length > 0) {
      (analysis as any).pickupCities = parsed.pickupCities;
    }

    const duplicate = await this.posts.findDuplicate(
      finalPhone,
      finalFromCity,
      finalToCity,
      finalType,
    );

    if (duplicate) {
      this.logger.log("Duplicate post skipped");
      return;
    }

    const savedPost = await this.posts.create({
      chatId,
      groupName,
      userId: telegramId,
      username: ctx.from.username,
      type: finalType,
      phone: finalPhone,
      fromCity: finalFromCity,
      toCity: finalToCity,
      seats: parsed.seats,
      car: finalCar,
      text,
      keywords: analysis.keywords.join(','),
      aiConfidence: analysis.confidence,
      isAiVerified: analysis.confidence >= 0.7,
      aiRawResponse: analysis.aiRaw ?? null,
      departureTime: analysis.time?.departureTime ?? parsed.time?.departureTime ?? null,
      pickupCities: parsed.pickupCities ? parsed.pickupCities.join(',') : undefined,
    });

    await this.userService.incrementPostCount(telegramId);

    await this.learningService.recordAnalysis(text, finalType, finalFromCity, finalToCity);
    this.localClassifier.learnFromMessage(text, finalType);

    this.searchService.invalidateCache();

    if (finalType === 'driver' && finalFromCity) {
      this.driverService.setOnline(telegramId, finalFromCity, parsed.seats ?? undefined);
    }

    const matches = await this.matching.findMatches({
      type: finalType,
      fromCity: finalFromCity,
      toCity: finalToCity,
    });

    if (matches.length > 0) {
      this.logger.log(`✅ MATCH! ${matches.length} ta mos e'lon topildi: ${finalFromCity}→${finalToCity}`);

      const smartReply = await this.aiService.generateSmartReply(analysis);
      const oppositeType = finalType === 'driver' ? 'Yo\'lovchi' : 'Haydovchi';

      const matchLines = [
        '🚕 TaxiHub AI — Mos topildi!',
        '',
        `📍 ${parsed.pickupCities && parsed.pickupCities.length > 1 
          ? parsed.pickupCities.join(', ') + ' → ' + finalToCity 
          : finalFromCity + ' → ' + finalToCity}`,
      ];

      if (smartReply) {
        matchLines.push(smartReply, '');
      }

      matchLines.push(`🔍 ${matches.length} ta ${oppositeType.toLowerCase()} topildi:`);
      matchLines.push('');

      const buttons: any[] = [];

      matches.slice(0, 3).forEach((match, i) => {
        const matchName = match.user ? [match.user.firstName, match.user.lastName].filter(Boolean).join(' ') : '';
        const matchNick = match.username ? `@${match.username}` : (match.user?.username ? `@${match.user.username}` : '');
        const phone = match.phone ?? match.user?.phone ?? '';
        const phoneDisplay = phone ? formatPhoneDisplay(phone) : '';
        matchLines.push(`${i + 1}. ${matchName || matchNick || 'Noma\'lum'}`);
        if (match.userId) matchLines.push(`   🆔 ID: ${match.userId}`);
        if (matchNick) matchLines.push(`   📱 Telegram: ${matchNick}`);
        if (phoneDisplay) matchLines.push(`   📞 <a href="tel:+998${phone}">${phoneDisplay}</a>`);
        if (match.car) matchLines.push(`   🚗 ${match.car}`);
        const pickupCities = match.pickupCities ? match.pickupCities.split(',') : [];
        if (pickupCities.length > 1) {
          matchLines.push(`   📍 ${pickupCities.join(', ')} → ${match.toCity}`);
        } else {
          matchLines.push(`   📍 ${match.fromCity} → ${match.toCity}`);
        }

        if (match.departureTime) {
          const dep = new Date(match.departureTime);
          matchLines.push(`   ⏰ Ketish: ${String(dep.getHours()).padStart(2, '0')}:${String(dep.getMinutes()).padStart(2, '0')}`);
        }

        if (match.seats != null && match.seats > 0 && finalType === 'passenger') {
          matchLines.push(`   💺 ${match.seats} ta joy bor`);
          buttons.push([Markup.button.callback(
            `🎫 Joy olish (${match.seats} ta qoldi)`,
            `claim_seat_${match.id}`,
          )]);
        }

        matchLines.push('');
      });

      if (matches.length > 3) {
        matchLines.push(`... va yana ${matches.length - 3} ta`);
      }

      matchLines.push('📞 Bog\'lanish uchun telefon raqamini bosing');

      if (buttons.length > 0) {
        await ctx.reply(matchLines.join('\n'), {
          parse_mode: 'HTML',
          ...Markup.inlineKeyboard(buttons),
        });
      } else {
        await ctx.reply(matchLines.join('\n'), { parse_mode: 'HTML' });
      }

      for (const match of matches) {
        if (match.userId) {
          const matchedUser = await this.userService.findByTelegramId(match.userId);
          if (matchedUser) {
            const newPosterName = ctx.from.username ? `@${ctx.from.username}` : ctx.from.first_name;

            const oppositeType = finalType === 'driver' ? 'yo\'lovchi' : 'haydovchi';

            await this.notificationService.notifyMatch(matchedUser.id, {
              fromCity: finalFromCity ?? '',
              toCity: finalToCity ?? '',
              type: finalType,
              phone: finalPhone ?? undefined,
              car: finalCar ?? undefined,
            });

            try {
              const matchTelegramId = Number(match.userId);
              if (matchTelegramId && !isNaN(matchTelegramId) && matchTelegramId !== 1087968824) {
                let dmText =
                  `🚕 TaxiHub AI — Mos topildi!\n\n` +
                  `📍 ${finalFromCity} → ${finalToCity}\n` +
                  `👤 ${newPosterName} yangi ${oppositeType}\n`;
                if (finalCar) dmText += `🚗 ${finalCar}\n`;
                if (finalPhone) dmText += `📞 ${formatPhoneDisplay(finalPhone)}\n`;
                if (match.seats != null && match.seats > 0 && finalType === 'passenger') {
                  dmText += `💺 ${match.seats} ta joy bor\n`;
                }
                if (match.departureTime) {
                  const dep = new Date(match.departureTime);
                  dmText += `⏰ Ketish: ${String(dep.getHours()).padStart(2, '0')}:${String(dep.getMinutes()).padStart(2, '0')}\n`;
                }
                dmText += `\n💬 Guruh: ${groupName}`;

                await ctx.telegram.sendMessage(matchTelegramId, dmText);
                this.logger.log(`📤 DM yuborildi: ${match.userId} ga`);
              }
            } catch (e) {
              this.logger.warn(`DM yuborib bo'lmadi: ${match.userId}`);
            }
          }
        }
      }
    } else {
      this.logger.log(`ℹ️ Mos e'lon topilmadi: ${finalFromCity}→${finalToCity}`);
    }

    if (isGroup && analysis.suggestedAction && analysis.confidence >= 0.5) {
      try {
        const suggestionText = [
          `💡 TaxiHub AI taklifi:`,
          '',
          analysis.suggestedAction,
          '',
          '🤖 Bot orqali bron qilish uchun: /book',
        ].join('\n');

        await ctx.reply(suggestionText);
      } catch (e) {
        this.logger.warn('Auto-suggest xatosi');
      }
    }

    this.logger.log(`Saved: ${parsed.type} | ${parsed.fromCity}→${parsed.toCity} | group=${groupName}`);
  }
}
