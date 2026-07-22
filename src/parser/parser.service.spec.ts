import { ParserService } from './parser.service';


describe('ParserService', () => {
  it('exposes analyze for text parsing', () => {
    const service = new ParserService();

    const result = service.analyze('Mashina Tashkent Samarkand 998901234567');

    expect(result).toMatchObject({
      type: 'driver',
      fromCity: 'Tashkent',
      toCity: 'Samarkand',
    });
  });
});
