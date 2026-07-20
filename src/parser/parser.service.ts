import { Injectable } from "@nestjs/common";
import { normalizePhone } from "../common/phone.util";
import { CARS } from "../common/cars";
import { CITIES } from "../common/cities";

@Injectable()
export class ParserService {

  parse(text: string) {

    const phone = normalizePhone(text);

    let car: string | null = null;

    for (const c of CARS) {

      if (text.toLowerCase().includes(c.toLowerCase())) {

        car = c;

        break;

      }

    }

    const foundCities: string[] = [];

    for (const city of CITIES) {

      if (text.toLowerCase().includes(city.toLowerCase())) {

        foundCities.push(city);

      }

    }

    const fromCity = foundCities[0] ?? null;

    const toCity = foundCities[1] ?? null;

    const type =
      text.toLowerCase().includes("mashina")
        ? "driver"
        : "passenger";

    return {

      type,

      phone,

      car,

      fromCity,

      toCity,

      original: text,

      createdAt: new Date(),

    };

  }

}