import { Injectable } from '@nestjs/common';
import { SearchService } from '../search/search.service';

@Injectable()
export class MatchingService {
  constructor(private readonly searchService: SearchService) {}

  async findMatches(post: { type: string; fromCity: string | null; toCity: string | null; pickupCities?: string[] }) {
    if (!post.fromCity || !post.toCity) {
      return [];
    }

    const oppositeType = post.type === 'driver' ? 'passenger' : 'driver';

    return this.searchService.findMatches({
      type: oppositeType,
      fromCity: post.fromCity,
      toCity: post.toCity,
    });
  }
}
