export const CITIES = [
  "Andijon",
  "Asaka",
  "Shahrixon",
  "Paxtaobod",
  "Xo'jaobod",
  "Marhamat",
  "Baliqchi",
  "Bo'z",
  "Ulug'nor",

  "Farg'ona",
  "Marg'ilon",
  "Quva",
  "Quvasoy",
  "Rishton",
  "Oltiariq",
  "Qo'qon",
  "Beshariq",
  "Dang'ara",
  "Bag'dod",
  "Furqat",
  "Yozyovon",
  "Uchko'prik",

  "Namangan",
  "Chust",
  "Pop",
  "Kosonsoy",
  "To'raqo'rg'on",
  "Uychi",
  "Mingbuloq",
  "Norin",
  "Yangiqo'rg'on",

  "Toshkent",
  "Samarqand",
  "Buxoro",
  "Jizzax",
  "Navoiy",
  "Xiva",
  "Nukus",
  "Qarshi",
  "Termiz",
];

export const REGION_CITIES: Record<string, string[]> = {
  "Andijon": ["Asaka", "Shahrixon", "Paxtaobod", "Xo'jaobod", "Marhamat", "Baliqchi", "Bo'z", "Ulug'nor"],
  "Farg'ona": ["Marg'ilon", "Quva", "Quvasoy", "Rishton", "Oltiariq", "Qo'qon", "Beshariq", "Dang'ara", "Bag'dod", "Furqat", "Yozyovon", "Uchko'prik"],
  "Namangan": ["Chust", "Pop", "Kosonsoy", "To'raqo'rg'on", "Uychi", "Mingbuloq", "Norin", "Yangiqo'rg'on"],
};

export function resolveSubDestination(mentionedCities: string[]): { fromCity: string | null; toCity: string | null; pickupCities: string[] } {
  if (mentionedCities.length === 0) return { fromCity: null, toCity: null, pickupCities: [] };
  if (mentionedCities.length === 1) return { fromCity: mentionedCities[0], toCity: null, pickupCities: [] };

  let fromCity = mentionedCities[0];
  let toCity = mentionedCities.length > 1 ? mentionedCities[mentionedCities.length - 1] : null;
  const pickupCities = mentionedCities.length > 2 ? mentionedCities.slice(1, -1) : [];

  for (const [region, subCities] of Object.entries(REGION_CITIES)) {
    if (mentionedCities.includes(region)) {
      const specificCity = mentionedCities.find(c => subCities.includes(c));
      if (specificCity) {
        if (fromCity === region) fromCity = specificCity;
        else if (toCity === region) toCity = specificCity;
        const pickupIndex = pickupCities.indexOf(region);
        if (pickupIndex !== -1) {
          pickupCities[pickupIndex] = specificCity;
        }
      }
    }
  }

  return { fromCity, toCity, pickupCities };
}