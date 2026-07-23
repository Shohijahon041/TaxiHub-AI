import { Injectable } from '@nestjs/common';
import { normalizePhone } from '../common/phone.util';
import { CARS } from '../common/cars';
import { CITIES } from '../common/cities';
import { normalizeText, parseTime, TimeInfo } from '../common/text.util';

const CITY_ALIASES: Record<string, string> = {
  tashkent: 'Toshkent',
  toshkent: 'Toshkent',
  samarkand: 'Samarqand',
  samarqand: 'Samarqand',
  bukhara: 'Buxoro',
  buxoro: 'Buxoro',
  namangan: 'Namangan',
  andijan: 'Andijon',
  andijon: 'Andijon',
  fergana: "Farg'ona",
  fargona: "Farg'ona",
  khiva: 'Xiva',
  xiva: 'Xiva',
  nukus: 'Nukus',
  karshi: 'Qarshi',
  qarshi: 'Qarshi',
  termez: 'Termiz',
  termiz: 'Termiz',
  jizzakh: 'Jizzax',
  jizzax: 'Jizzax',
  navoi: 'Navoiy',
  navoiy: 'Navoiy',
};

@Injectable()
export class ParserService {
  analyze(text: string) {
    return this.parse(text);
  }

  parse(text: string) {
    const normalized = normalizeText(text);
    const phone = normalizePhone(text);

    let car: string | null = null;
    for (const c of CARS) {
      if (normalized.toLowerCase().includes(c.toLowerCase())) {
        car = c;
        break;
      }
    }

    const foundCities: string[] = [];
    const normalizedLower = normalized.toLowerCase().replace(/['']/g, '');

    for (const city of CITIES) {
      const normalizedCity = city.toLowerCase().replace(/['']/g, '');

      if (normalizedLower.includes(normalizedCity)) {
        foundCities.push(city);
        continue;
      }

      const alias = CITY_ALIASES[normalizedCity];
      if (
        alias &&
        normalizedLower.includes(alias.toLowerCase().replace(/['']/g, ''))
      ) {
        foundCities.push(alias);
      }
    }

    const fromCity = foundCities[0] ?? null;
    const toCity = foundCities[1] ?? null;

    const type = this.detectType(normalized, car);
    const timeInfo = parseTime(text);

    const seatsMatch = text.match(/\b(\d+)\s*(ta|tadan|joy|o'rin)\b/i);
    const seats = seatsMatch ? Number(seatsMatch[1]) : null;

    return {
      type,
      phone,
      car,
      seats,
      fromCity,
      toCity,
      time: timeInfo,
      original: text,
      normalized,
      createdAt: new Date(),
    };
  }

  private detectType(text: string, car: string | null): 'driver' | 'passenger' {
    const lower = text.toLowerCase();

    const strongDriverSignals = [
      'olib ketaman',
      'olib boraman',
      'olib ketadi',
      'olib boradi',
      'olib ketamiz',
      'olib boramiz',
      'haydovchi',
      'mashina bilan',
      'mashinada',
      'taksi',
      'taxi',
      'safe',
      "yo'nalish",
      'qatnov',
      'kunlik',
      'haftalik',
      'chipta',
      'joy bor',
      'joy bor ekan',
      "o'rin bor",
      "o'rin bor ekan",
      "bo'sh joy",
      'ketadi',
      'boradi',
      'yuramiz',
      'yuraman',
      'yuradi',
      'ketamiz',
      'boramiz',
      'olib ketamiz',
      'olib boramiz',
      'olib ketasiz',
      'olib borasiz',
      'Ketamiz',
    ];

    const strongPassengerSignals = [
      "yo'lovchi",
      'ketaman',
      'boraman',
      "o'tiradi",
      'menga kerak',
      'menga mashina kerak',
      'mashina kerak',
      'joy topildi',
      "yo'l topildi",
    ];

    if (car) {
      if (
        lower.includes('mashina kerak') ||
        lower.includes('mashina topildi') ||
        lower.includes('menga mashina')
      ) {
        return 'passenger';
      }
      return 'driver';
    }

    for (const kw of strongDriverSignals) {
      if (lower.includes(kw)) return 'driver';
    }

    for (const kw of strongPassengerSignals) {
      if (lower.includes(kw)) return 'passenger';
    }

    if (
      (lower.includes('dan') || lower.includes('ga')) &&
      (lower.includes('yur') || lower.includes('ket') || lower.includes('bor'))
    ) {
      return 'driver';
    }

    return 'passenger';
  }
}
