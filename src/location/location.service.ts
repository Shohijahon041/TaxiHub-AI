import { Injectable } from '@nestjs/common';

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface LocationResult {
  city: string | null;
  address: string | null;
  coordinates: Coordinates;
}

@Injectable()
export class LocationService {
  private readonly cityCoordinates: Record<string, Coordinates> = {
    'Toshkent': { latitude: 41.2995, longitude: 69.2401 },
    'Samarqand': { latitude: 39.6542, longitude: 66.9597 },
    'Buxoro': { latitude: 39.7747, longitude: 64.4286 },
    'Namangan': { latitude: 41.0011, longitude: 71.6726 },
    'Andijon': { latitude: 40.7821, longitude: 72.3442 },
    'Farg\'ona': { latitude: 40.3842, longitude: 71.7897 },
    'Qarshi': { latitude: 38.8634, longitude: 65.7942 },
    'Xiva': { latitude: 41.3786, longitude: 60.3564 },
    'Nukus': { latitude: 42.4604, longitude: 59.6022 },
    'Termiz': { latitude: 37.2242, longitude: 67.2786 },
    'Jizzax': { latitude: 40.1158, longitude: 67.8414 },
    'Navoiy': { latitude: 40.0842, longitude: 65.3764 },
  };

  getLocationFromText(text: string): LocationResult | null {
    const lowerText = text.toLowerCase();

    for (const [city, coords] of Object.entries(this.cityCoordinates)) {
      if (lowerText.includes(city.toLowerCase())) {
        return {
          city,
          address: null,
          coordinates: coords,
        };
      }
    }

    return null;
  }

  getDistance(city1: string, city2: string): number | null {
    const coords1 = this.cityCoordinates[city1];
    const coords2 = this.cityCoordinates[city2];

    if (!coords1 || !coords2) return null;

    return this.calculateDistance(coords1, coords2);
  }

  private calculateDistance(from: Coordinates, to: Coordinates): number {
    const R = 6371;
    const dLat = this.toRad(to.latitude - from.latitude);
    const dLon = this.toRad(to.longitude - from.longitude);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRad(from.latitude)) *
        Math.cos(this.toRad(to.latitude)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  private toRad(deg: number): number {
    return deg * (Math.PI / 180);
  }

  getMapUrl(city: string): string | null {
    const coords = this.cityCoordinates[city];
    if (!coords) return null;
    return `https://www.google.com/maps?q=${coords.latitude},${coords.longitude}`;
  }

  getNearbyCities(city: string, radiusKm: number = 200): string[] {
    const coords = this.cityCoordinates[city];
    if (!coords) return [];

    return Object.entries(this.cityCoordinates)
      .filter(([name, c]) => {
        if (name === city) return false;
        const distance = this.calculateDistance(coords, c);
        return distance <= radiusKm;
      })
      .sort(([, a], [, b]) => {
        const distA = this.calculateDistance(coords, a);
        const distB = this.calculateDistance(coords, b);
        return distA - distB;
      })
      .map(([name]) => name);
  }

  formatDistance(distanceKm: number): string {
    if (distanceKm < 1) return `${Math.round(distanceKm * 1000)} m`;
    return `${Math.round(distanceKm)} km`;
  }
}
