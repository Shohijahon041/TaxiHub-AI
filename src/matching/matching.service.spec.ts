import { MatchingService } from './matching.service';

describe('MatchingService', () => {
  it('finds opposite-type posts for the same route', async () => {
    const searchService = {
      findMatches: jest.fn().mockResolvedValue([
        { id: 1, type: 'passenger', fromCity: 'Tashkent', toCity: 'Samarkand' },
      ]),
    };

    const service = new MatchingService(searchService as any);
    const result = await service.findMatches({
      type: 'driver',
      fromCity: 'Tashkent',
      toCity: 'Samarkand',
    });

    expect(result).toHaveLength(1);
    expect(result[0].type).toBe('passenger');
  });
});
