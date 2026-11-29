import { FakeNewsScanner } from '../src/services/scanning/FakeNewsScanner';
import { GeminiAIProvider } from '../src/services/scanning/GeminiAIProvider';
import { apiCache } from '../src/services/cache/CacheService';

describe('Multi-Source Fake News & Claim Verification Engine', () => {
  const originalFetch = global.fetch;
  const originalGoogleKey = process.env.GOOGLE_KEY;
  const originalFactCheckKey = process.env.GOOGLE_FACT_CHECK_KEY;

  afterEach(() => {
    apiCache.clear();
    global.fetch = originalFetch;
    if (originalGoogleKey === undefined) delete process.env.GOOGLE_KEY;
    else process.env.GOOGLE_KEY = originalGoogleKey;

    if (originalFactCheckKey === undefined) delete process.env.GOOGLE_FACT_CHECK_KEY;
    else process.env.GOOGLE_FACT_CHECK_KEY = originalFactCheckKey;

    jest.restoreAllMocks();
  });

  it('catches contradictory claim ("putin the president of india") using Wikipedia/Wikidata evidence and returns DANGEROUS + explanation', async () => {
    delete process.env.GOOGLE_KEY;
    delete process.env.GOOGLE_FACT_CHECK_KEY;

    global.fetch = jest.fn().mockImplementation(async (rawUrl: string) => {
      const url = String(rawUrl);

      if (url.includes('en.wikipedia.org/w/api.php')) {
        return {
          ok: true,
          json: async () => ({
            query: {
              search: [{ title: 'Vladimir Putin' }, { title: 'President of India' }],
            },
          }),
        };
      }

      if (url.includes('en.wikipedia.org/api/rest_v1/page/summary/Vladimir_Putin')) {
        return {
          ok: true,
          json: async () => ({
            title: 'Vladimir Putin',
            description: 'President of Russia',
            extract:
              'Vladimir Vladimirovich Putin is a Russian politician and former intelligence officer who has served as the president of Russia since 2012.',
            content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/Vladimir_Putin' } },
          }),
        };
      }

      if (url.includes('en.wikipedia.org/api/rest_v1/page/summary/President_of_India')) {
        return {
          ok: true,
          json: async () => ({
            title: 'President of India',
            description: 'Head of state of India',
            extract:
              'The president of India is the head of state of the Republic of India. Droupadi Murmu is the 15th and current president, having taken office on 25 July 2022.',
            content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/President_of_India' } },
          }),
        };
      }

      if (url.includes('www.wikidata.org/w/api.php')) {
        return {
          ok: true,
          json: async () => ({
            search: [
              {
                id: 'Q7747',
                label: 'Vladimir Putin',
                description: 'President of Russia',
                concepturi: 'http://www.wikidata.org/entity/Q7747',
              },
            ],
          }),
        };
      }

      return { ok: true, json: async () => ({ articles: [] }) };
    }) as any;

    const scanner = new FakeNewsScanner();
    const result = await scanner.scan('putin the president of india');

    expect(result.mode).toBe('LIVE_WEB_FACT_CHECK');
    expect(result.level).toBe('DANGEROUS');
    expect(result.score).toBeGreaterThanOrEqual(80);
    expect(result.metadata?.factCheck.truthStatus).toBe('FALSE');
    expect(result.metadata?.factCheck.explanation).toMatch(/President of Russia/i);
    expect(result.metadata?.factCheck.sources.length).toBeGreaterThanOrEqual(2);
    expect(result.indicators.some((s) => s.category === 'FACTUAL_CONTRADICTION')).toBe(true);
  });

  it('verifies true factual claims with matching Wikipedia evidence and returns SAFE (<= 20)', async () => {
    delete process.env.GOOGLE_KEY;
    delete process.env.GOOGLE_FACT_CHECK_KEY;

    global.fetch = jest.fn().mockImplementation(async (rawUrl: string) => {
      const url = String(rawUrl);

      if (url.includes('en.wikipedia.org/w/api.php')) {
        return {
          ok: true,
          json: async () => ({
            query: {
              search: [{ title: 'Droupadi Murmu' }, { title: 'President of India' }],
            },
          }),
        };
      }

      if (url.includes('en.wikipedia.org/api/rest_v1/page/summary/Droupadi_Murmu')) {
        return {
          ok: true,
          json: async () => ({
            title: 'Droupadi Murmu',
            description: 'President of India since 2022',
            extract:
              'Droupadi Murmu is an Indian politician who has served as the 15th president of India since 2022.',
            content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/Droupadi_Murmu' } },
          }),
        };
      }

      if (url.includes('en.wikipedia.org/api/rest_v1/page/summary/President_of_India')) {
        return {
          ok: true,
          json: async () => ({
            title: 'President of India',
            description: 'Head of state of India',
            extract:
              'Droupadi Murmu is the 15th and current president of India, having taken office on 25 July 2022.',
            content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/President_of_India' } },
          }),
        };
      }

      if (url.includes('www.wikidata.org/w/api.php')) {
        return {
          ok: true,
          json: async () => ({
            search: [
              {
                id: 'Q5308338',
                label: 'Droupadi Murmu',
                description: '15th President of India',
                concepturi: 'http://www.wikidata.org/entity/Q5308338',
              },
            ],
          }),
        };
      }

      return { ok: true, json: async () => ({ articles: [] }) };
    }) as any;

    const scanner = new FakeNewsScanner();
    const result = await scanner.scan('Droupadi Murmu is the president of India');

    expect(result.mode).toBe('LIVE_WEB_FACT_CHECK');
    expect(result.level).toBe('SAFE');
    expect(result.score).toBeLessThanOrEqual(20);
    expect(result.metadata?.factCheck.truthStatus).toBe('TRUE');
    expect(result.metadata?.factCheck.sources.some((s) => s.source === 'Wikipedia')).toBe(true);
    expect(result.indicators.some((s) => s.category === 'VERIFIED_SOURCE_MATCH')).toBe(true);
  });

  it('flags Google Fact Check API debunked claims as DANGEROUS with publisher citation', async () => {
    delete process.env.GOOGLE_KEY;
    process.env.GOOGLE_FACT_CHECK_KEY = 'mock-fact-check-key';

    global.fetch = jest.fn().mockImplementation(async (rawUrl: string) => {
      const url = String(rawUrl);

      if (url.includes('factchecktools.googleapis.com')) {
        return {
          ok: true,
          json: async () => ({
            claims: [
              {
                text: '5G towers spread COVID-19',
                claimReview: [
                  {
                    publisher: { name: 'Reuters Fact Check' },
                    url: 'https://www.reuters.com/fact-check/5g-covid-false',
                    title: 'Fact Check: 5G radio waves do not spread COVID-19',
                    textualRating: 'False',
                  },
                ],
              },
            ],
          }),
        };
      }

      return { ok: true, json: async () => ({ query: { search: [] }, search: [], articles: [] }) };
    }) as any;

    const scanner = new FakeNewsScanner();
    const result = await scanner.scan('5G towers spread COVID-19');

    expect(result.level).toBe('DANGEROUS');
    expect(result.score).toBeGreaterThanOrEqual(80);
    expect(result.metadata?.factCheck.truthStatus).toBe('FALSE');
    expect(result.metadata?.factCheck.explanation).toContain('Reuters Fact Check');
    expect(
      result.metadata?.factCheck.sources.some(
        (s) => s.source === 'Google Fact Check' && s.url === 'https://www.reuters.com/fact-check/5g-covid-false'
      )
    ).toBe(true);
    expect(result.indicators.some((s) => s.category === 'FACT_CHECK_DEBUNKED')).toBe(true);
  });

  it('uses Gemini AI grounded verification when GOOGLE_KEY is configured', async () => {
    process.env.GOOGLE_KEY = 'mock-gemini-key';

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ query: { search: [] }, search: [], articles: [] }),
    } as any);

    const mockProvider = new GeminiAIProvider('mock-gemini-key');
    jest.spyOn(mockProvider, 'generateJsonWithCascade').mockResolvedValue({
      model: 'gemini-3.1-flash-lite',
      data: {
        truthStatus: 'FALSE',
        riskScore: 92,
        confidence: 96,
        explanation: 'False. Vladimir Putin is the President of Russia, not India. Droupadi Murmu serves as the President of India.',
        signals: [
          {
            category: 'FACTUAL_CONTRADICTION',
            confidence: 0.96,
            description: 'Claim assigns the presidency of India to the President of Russia.',
            scoreImpact: 92,
          },
        ],
      },
    });

    const scanner = new FakeNewsScanner(mockProvider);
    const result = await scanner.scan('putin the president of india');

    expect(result.mode).toBe('LIVE_WEB_FACT_CHECK (gemini-3.1-flash-lite)');
    expect(result.level).toBe('DANGEROUS');
    expect(result.score).toBe(92);
    expect(result.confidence).toBeCloseTo(0.96);
    expect(result.metadata?.factCheck.truthStatus).toBe('FALSE');
    expect(result.metadata?.factCheck.explanation).toContain('Droupadi Murmu');
  });
});
