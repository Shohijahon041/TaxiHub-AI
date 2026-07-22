import { Injectable } from "@nestjs/common";
import { normalizePhone } from "../common/phone.util";
import { normalizeText, parseTime, TimeInfo } from "../common/text.util";
import { DRIVER_SIGNALS, PASSENGER_SIGNALS, CAR_KEYWORDS } from "../common/signals";
import { CITIES } from "../common/cities";

const CITY_ALIASES: Record<string, string> = {
  tashkent: "Toshkent",
  toshkent: "Toshkent",
  samarkand: "Samarqand",
  samarqand: "Samarqand",
  bukhara: "Buxoro",
  buxoro: "Buxoro",
  namangan: "Namangan",
  andijan: "Andijon",
  andijon: "Andijon",
  fergana: "Farg'ona",
  fargona: "Farg'ona",
  khiva: "Xiva",
  xiva: "Xiva",
  nukus: "Nukus",
  karshi: "Qarshi",
  qarshi: "Qarshi",
  termez: "Termiz",
  termiz: "Termiz",
  jizzakh: "Jizzax",
  jizzax: "Jizzax",
  navoi: "Navoiy",
  navoiy: "Navoiy",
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
    for (const c of CAR_KEYWORDS) {
      if (normalized.toLowerCase().includes(c.toLowerCase())) {
        car = c;
        break;
      }
    }

    const foundCities: string[] = [];
    const normalizedLower = normalized.toLowerCase().replace(/['']/g, "");

    for (const city of CITIES) {
      const normalizedCity = city.toLowerCase().replace(/['']/g, "");
      if (normalizedLower.includes(normalizedCity)) {
        foundCities.push(city);
        continue;
      }
      const alias = CITY_ALIASES[normalizedCity];
      if (alias && normalizedLower.includes(alias.toLowerCase().replace(/['']/g, ""))) {
        foundCities.push(alias);
      }
    }

    const fromCity = foundCities[0] ?? null;
    const toCity = foundCities[1] ?? null;
    const type = this.detectType(normalized, car);
    const timeInfo = parseTime(text);
    const seatsMatch = text.match(/\b(\d+)\s*(ta|tadan|joy|o'rin)\b/i);
    const seats = seatsMatch ? Number(seatsMatch[1]) : null;

    return { type, phone, car, seats, fromCity, toCity, time: timeInfo, original: text, normalized, createdAt: new Date() };
  }

  private detectType(text: string, car: string | null): 'driver' | 'passenger' {
    const lower = text.toLowerCase();
    const normalizedNoAccent = lower.replace(/['`']/g, "'");

    // 1. Agar mashina nomi bor → haydovchi (lekin "mashina kerak" bo'lmasin)
    if (car) {
      const isAskingForCar = PASSENGER_SIGNALS.some(s => lower.includes(s));
      if (!isAskingForCar) return 'driver';
    }

    // 2. Yo'lovchi signallarini tekshirish (birinchi ustunlik)
    for (const signal of PASSENGER_SIGNALS) {
      if (normalizedNoAccent.includes(signal)) return 'passenger';
    }

    // 3. Haydovchi signallarini tekshirish
    for (const signal of DRIVER_SIGNALS) {
      if (normalizedNoAccent.includes(signal)) return 'driver';
    }

    // 4. "dan ... ga" + harakat → haydovchi
    if ((lower.includes('dan') || lower.includes('ga')) && (lower.includes('yur') || lower.includes('ket') || lower.includes('bor'))) {
      return 'driver';
    }

    return 'passenger';
  }
}
