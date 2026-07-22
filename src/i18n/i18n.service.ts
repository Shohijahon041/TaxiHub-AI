import { Injectable } from '@nestjs/common';
import { Locale, translations } from './translations';

@Injectable()
export class I18nService {
  private userLocales = new Map<string, Locale>();

  getUserLocale(telegramId: string): Locale {
    return this.userLocales.get(telegramId) ?? 'uz';
  }

  setUserLocale(telegramId: string, locale: Locale) {
    this.userLocales.set(telegramId, locale);
  }

  t(telegramId: string, key: string): string {
    const locale = this.getUserLocale(telegramId);
    return translations[locale]?.[key] ?? translations['uz'][key] ?? key;
  }

  getLanguageKeyboard() {
    return {
      inline_keyboard: [
        [
          { text: '🇺🇿 O\'zbek', callback_data: 'lang_uz' },
          { text: '🇷🇺 Русский', callback_data: 'lang_ru' },
          { text: '🇬🇧 English', callback_data: 'lang_en' },
        ],
      ],
    };
  }

  getAvailableLanguages(): { code: Locale; name: string; flag: string }[] {
    return [
      { code: 'uz', name: 'O\'zbek', flag: '🇺🇿' },
      { code: 'ru', name: 'Русский', flag: '🇷🇺' },
      { code: 'en', name: 'English', flag: '🇬🇧' },
    ];
  }
}
