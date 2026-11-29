import { urlScanner } from '../src/services/scanning/UrlScanner';
import { PlaybookService } from '../src/services/risk/PlaybookService';
import { RiskEngine } from '../src/services/risk/RiskEngine';
import { apiCache } from '../src/services/cache/CacheService';

describe('Batch 2: Live URL Threat Intel & Incident Playbooks', () => {
  const originalFetch = global.fetch;
  const originalSafeBrowsingKey = process.env.GOOGLE_SAFE_BROWSING_KEY;

  afterEach(() => {
    apiCache.clear();
    global.fetch = originalFetch;
    if (originalSafeBrowsingKey === undefined) {
      delete process.env.GOOGLE_SAFE_BROWSING_KEY;
    } else {
      process.env.GOOGLE_SAFE_BROWSING_KEY = originalSafeBrowsingKey;
    }
    jest.restoreAllMocks();
  });

  describe('UrlScanner RDAP Domain Age & Threat Intel', () => {
    it('flags domains registered < 30 days ago with NEWLY_REGISTERED_DOMAIN (+30)', async () => {
      const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString();
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          events: [{ eventAction: 'registration', eventDate: tenDaysAgo }],
        }),
      } as any);

      const result = await urlScanner.scan('https://fresh-phish-portal.xyz/home');

      expect(result.indicators.some((s) => s.category === 'NEWLY_REGISTERED_DOMAIN')).toBe(true);
      expect(result.metadata?.domainIntel?.domain).toBe('fresh-phish-portal.xyz');
      expect(result.metadata?.domainIntel?.domainAgeDays).toBeGreaterThanOrEqual(9);
      expect(result.metadata?.domainIntel?.domainAgeDays).toBeLessThanOrEqual(11);
      expect(result.level).toBe('SUSPICIOUS'); // baseline 5 + 30 = 35
    });

    it('flags domains registered 30-90 days ago with RECENTLY_REGISTERED_DOMAIN (+15)', async () => {
      const sixtyDaysAgo = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString();
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          events: [{ eventAction: 'registration', eventDate: sixtyDaysAgo }],
        }),
      } as any);

      const result = await urlScanner.scan('https://recent-domain-check.org/portal');

      expect(result.indicators.some((s) => s.category === 'RECENTLY_REGISTERED_DOMAIN')).toBe(true);
      expect(result.metadata?.domainIntel?.domainAgeDays).toBeGreaterThanOrEqual(59);
      expect(result.metadata?.domainIntel?.domainAgeDays).toBeLessThanOrEqual(61);
      expect(result.score).toBe(20); // baseline 5 + 15
    });

    it('adds no age penalty for domains registered > 1 year ago', async () => {
      const twoYearsAgo = new Date(Date.now() - 730 * 24 * 60 * 60 * 1000).toISOString();
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          events: [{ eventAction: 'registration', eventDate: twoYearsAgo }],
        }),
      } as any);

      const result = await urlScanner.scan('https://established-company.com/about');

      expect(result.indicators.some((s) => s.category === 'NEWLY_REGISTERED_DOMAIN')).toBe(false);
      expect(result.indicators.some((s) => s.category === 'RECENTLY_REGISTERED_DOMAIN')).toBe(false);
      expect(result.metadata?.domainIntel?.domainAgeDays).toBeGreaterThanOrEqual(729);
      expect(result.level).toBe('SAFE');
    });

    it('fails gracefully when RDAP times out or errors without crashing the scan', async () => {
      global.fetch = jest.fn().mockRejectedValue(new Error('The operation was aborted due to timeout'));

      const result = await urlScanner.scan('http://timeout-fallback-test.com/login');

      expect(result.level).toBe('SUSPICIOUS'); // HTTP (+20) + login (+20) + baseline 5 = 45
      expect(result.metadata?.domainIntel).toBeUndefined();
    });

    it('skips external RDAP lookups for IP literals and localhost (SSRF protection)', async () => {
      const fetchSpy = jest.fn();
      global.fetch = fetchSpy as any;

      await urlScanner.scan('http://192.168.1.10/login');
      await urlScanner.scan('http://localhost:4000/admin');

      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('flags Safe Browsing matches with critical SAFE_BROWSING_MATCH (+75) when key is configured', async () => {
      process.env.GOOGLE_SAFE_BROWSING_KEY = 'test-safe-browsing-key';
      const twoYearsAgo = new Date(Date.now() - 730 * 24 * 60 * 60 * 1000).toISOString();

      global.fetch = jest.fn().mockImplementation(async (url: string) => {
        if (url.includes('safebrowsing.googleapis.com')) {
          return {
            ok: true,
            json: async () => ({
              matches: [{ threatType: 'SOCIAL_ENGINEERING' }],
            }),
          };
        }
        return {
          ok: true,
          json: async () => ({
            events: [{ eventAction: 'registration', eventDate: twoYearsAgo }],
          }),
        };
      }) as any;

      const result = await urlScanner.scan('https://evil-phish-match.com/home');

      expect(result.indicators.some((s) => s.category === 'SAFE_BROWSING_MATCH')).toBe(true);
      expect(result.metadata?.domainIntel?.safeBrowsingMatch).toBe(true);
      expect(result.level).toBe('DANGEROUS');
      expect(result.score).toBeGreaterThanOrEqual(70);
    });
  });

  describe('PlaybookService & RiskEngine Playbooks', () => {
    it('returns UPI/financial recovery steps including cybercrime.gov.in and 1930 for UPI scams', () => {
      const playbook = PlaybookService.generatePlaybook(
        'DANGEROUS',
        [
          { category: 'UPI_QR_PAYMENT', confidence: 1, description: 'UPI QR', scoreImpact: 25 },
          { category: 'UPI_SCAM_PATTERN', confidence: 0.9, description: 'Prize scam', scoreImpact: 35 },
        ],
        'IMAGE'
      );

      expect(playbook.urgency).toBe('CRITICAL');
      expect(playbook.steps.some((s) => s.includes('cybercrime.gov.in'))).toBe(true);
      expect(playbook.steps.some((s) => s.includes('1930'))).toBe(true);
      expect(playbook.steps.some((s) => s.toLowerCase().includes('upi'))).toBe(true);
    });

    it('returns credential protection steps (password change, 2FA, session revocation) for phishing links', () => {
      const playbook = PlaybookService.generatePlaybook(
        'DANGEROUS',
        [
          { category: 'PHISHING', confidence: 0.9, description: 'Phishing keywords', scoreImpact: 40 },
          { category: 'NEWLY_REGISTERED_DOMAIN', confidence: 0.9, description: 'New domain', scoreImpact: 30 },
        ],
        'URL'
      );

      expect(playbook.urgency).toBe('HIGH');
      expect(playbook.steps.some((s) => s.toLowerCase().includes('password'))).toBe(true);
      expect(playbook.steps.some((s) => s.includes('2FA'))).toBe(true);
      expect(playbook.steps.some((s) => s.toLowerCase().includes('session'))).toBe(true);
    });

    it('returns non-alarmist hygiene guidance for SAFE scans and attaches playbook in RiskEngine', () => {
      const risk = RiskEngine.calculateRisk(
        0,
        [{ category: 'SAFE', confidence: 0.9, description: 'Clean', scoreImpact: 0 }],
        0.9,
        'URL'
      );

      expect(risk.level).toBe('SAFE');
      expect(risk.playbook).toBeDefined();
      expect(risk.playbook?.urgency).toBe('LOW');
      expect(risk.playbook?.steps.length).toBeGreaterThan(0);
    });
  });
});
