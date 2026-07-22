import { Injectable } from '@nestjs/common';

export interface Location {
  latitude: number;
  longitude: number;
  timestamp: Date;
}

export interface TrackingSession {
  driverId: string;
  isActive: boolean;
  startedAt: Date;
  locations: Location[];
}

@Injectable()
export class TrackingService {
  private sessions = new Map<string, TrackingSession>();

  startTracking(driverId: string): void {
    this.sessions.set(driverId, {
      driverId,
      isActive: true,
      startedAt: new Date(),
      locations: [],
    });
  }

  stopTracking(driverId: string): void {
    const session = this.sessions.get(driverId);
    if (session) {
      session.isActive = false;
    }
  }

  updateLocation(driverId: string, latitude: number, longitude: number): void {
    const session = this.sessions.get(driverId);
    if (session && session.isActive) {
      session.locations.push({
        latitude,
        longitude,
        timestamp: new Date(),
      });
    }
  }

  getCurrentLocation(driverId: string): Location | null {
    const session = this.sessions.get(driverId);
    if (!session || session.locations.length === 0) {
      return null;
    }
    return session.locations[session.locations.length - 1];
  }

  getTrackingStatus(driverId: string): { isActive: boolean; locationCount: number } {
    const session = this.sessions.get(driverId);
    return {
      isActive: session?.isActive ?? false,
      locationCount: session?.locations.length ?? 0,
    };
  }

  getShareableLink(driverId: string): string | null {
    const location = this.getCurrentLocation(driverId);
    if (!location) return null;

    return `https://www.google.com/maps?q=${location.latitude},${location.longitude}`;
  }
}
