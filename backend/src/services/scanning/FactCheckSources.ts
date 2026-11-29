import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { apiCache } from '../cache/CacheService';

const FACT_CHECK_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes

export interface EvidenceItem {
  source: 'Wikipedia' | 'Wikidata' | 'GDELT' | 'Google Fact Check';
  title: string;
  snippet: string;
  url: string;
  rating?: string;
  publisher?: string;
  entityLabel?: string;
  entityDescription?: string;
}

export interface ParsedClaimEntities {
  cleanedClaim: string;
  keywords: string[];
  entities: string[];
  subjectCandidate?: string;
  roleOrPredicate?: string;
  objectCandidate?: string;
}

const STOPWORDS = new Set([
  'the',
  'a',
  'an',
  'is',
  'are',
  'was',
  'were',
  'be',
  'been',
  'being',
  'of',
  'in',
  'on',
  'at',
  'to',
  'for',
  'from',
  'by',
  'with',
  'as',
  'that',
  'this',
  'these',
  'those',
  'it',
  'its',
  'has',
  'have',
  'had',
  'do',
  'does',
  'did',
  'and',
  'or',
  'but',
  'not',
  'no',
  'true',
  'false',
  'claim',
  'claims',
  'claimed',
  'breaking',
  'news',
  'rumor',
  'rumour',
  'report',
  'reportedly',
  'just',
  'now',
  'today',
]);

const REQUEST_TIMEOUT_MS = 4000;
const USER_AGENT = 'ClarifyX/2.0 (https://clarifyx.vercel.app)';

export class FactCheckSources {
  /**
   * Parses a user claim into structured subject, predicate/role, object, and search keywords.
   */
  static parseClaim(rawClaim: string): ParsedClaimEntities {
    const cleanedClaim = rawClaim.replace(/\s+/g, ' ').trim();
    const normalized = cleanedClaim.replace(/[^\w\s'-]/g, ' ').replace(/\s+/g, ' ').trim();

    let subjectCandidate: string | undefined;
    let roleOrPredicate: string | undefined;
    let objectCandidate: string | undefined;

    // Pattern 1: "<Subject> [is/was/the] <Role> [of/in] <Object>"
    // e.g. "putin the president of india", "Modi is prime minister of Japan", "Eiffel Tower is in London"
    const roleMatch = normalized.match(
      /^(.+?)\s+(?:is|was|are|became|becomes)?\s*(?:the\s+|a\s+|an\s+)?(president|prime\s+minister|pm|chancellor|king|queen|monarch|leader|head\s+of\s+state|ceo|founder|governor|mayor|capital|located|situated|part)\s+(?:of|in|at)\s+(.+)$/i
    );

    if (roleMatch) {
      subjectCandidate = roleMatch[1].replace(/\b(is|was|are|the)\b/gi, '').trim();
      roleOrPredicate = roleMatch[2].trim().toLowerCase();
      objectCandidate = roleMatch[3].replace(/\b(the)\b/gi, '').trim();
    } else {
      // Pattern 2: "<Subject> [is/was] (in|from|born in) <Object>"
      const locMatch = normalized.match(/^(.+?)\s+(?:is|was|are)\s+(?:from|in|at|born in)\s+(.+)$/i);
      if (locMatch) {
        subjectCandidate = locMatch[1].trim();
        roleOrPredicate = 'location';
        objectCandidate = locMatch[2].trim();
      } else {
        // Pattern 3: "<Subject> [is] dead / died / alive"
        const statusMatch = normalized.match(/^(.+?)\s+(?:is|was|has)?\s*(dead|died|alive|passed away)$/i);
        if (statusMatch) {
          subjectCandidate = statusMatch[1].trim();
          roleOrPredicate = statusMatch[2].trim().toLowerCase();
        }
      }
    }

    const keywords = normalized
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length > 1 && !STOPWORDS.has(w));

    const entitySet = new Set<string>();
    if (subjectCandidate && subjectCandidate.length > 1) {
      entitySet.add(subjectCandidate);
    }
    if (roleOrPredicate && objectCandidate) {
      entitySet.add(`${roleOrPredicate} of ${objectCandidate}`);
    }
    if (objectCandidate && objectCandidate.length > 1) {
      entitySet.add(objectCandidate);
    }
    if (keywords.length > 0) {
      entitySet.add(keywords.slice(0, 5).join(' '));
    }

    return {
      cleanedClaim,
      keywords,
      entities: Array.from(entitySet),
      subjectCandidate,
      roleOrPredicate,
      objectCandidate,
    };
  }

  /**
   * Queries trusted public knowledge & fact-check APIs in parallel with strict 4s timeouts.
   */
  static async gatherEvidence(claim: string): Promise<EvidenceItem[]> {
    const parsed = this.parseClaim(claim);
    if (!parsed.cleanedClaim) return [];

    const hasFactKey = Boolean(
      process.env.GOOGLE_FACT_CHECK_KEY ||
        env.GOOGLE_FACT_CHECK_KEY ||
        process.env.GOOGLE_KEY ||
        env.GOOGLE_KEY
    );
    const cacheKey = `factcheck:${hasFactKey ? 'auth' : 'pub'}:${parsed.cleanedClaim.toLowerCase()}`;
    const cached = apiCache.get<EvidenceItem[]>(cacheKey);
    if (cached) {
      return cached;
    }

    const tasks: Array<Promise<EvidenceItem[]>> = [
      this.queryWikipedia(parsed),
      this.queryWikidata(parsed),
      this.queryGdelt(parsed),
      this.queryGoogleFactCheck(parsed.cleanedClaim),
    ];

    const settled = await Promise.allSettled(tasks);
    const collected: EvidenceItem[] = [];
    const seenUrls = new Set<string>();

    for (const res of settled) {
      if (res.status === 'fulfilled' && Array.isArray(res.value)) {
        for (const item of res.value) {
          const dedupeKey = `${item.source}:${item.url}:${item.title}`.toLowerCase();
          if (!seenUrls.has(dedupeKey)) {
            seenUrls.add(dedupeKey);
            collected.push(item);
          }
        }
      }
    }

    if (collected.length > 0) {
      apiCache.set(cacheKey, collected, FACT_CHECK_CACHE_TTL_MS);
    }

    return collected;
  }

  /**
   * Wikipedia API search + REST summary lookup (strictly hardcoded to en.wikipedia.org).
   */
  static async queryWikipedia(parsed: ParsedClaimEntities): Promise<EvidenceItem[]> {
    const searchQueries: string[] = [parsed.cleanedClaim];
    if (parsed.subjectCandidate && parsed.subjectCandidate.toLowerCase() !== parsed.cleanedClaim.toLowerCase()) {
      searchQueries.push(parsed.subjectCandidate);
    }
    if (parsed.roleOrPredicate && parsed.objectCandidate) {
      searchQueries.push(`${parsed.roleOrPredicate} of ${parsed.objectCandidate}`);
    }

    const titles = new Set<string>();

    await Promise.allSettled(
      searchQueries.slice(0, 3).map(async (q, idx) => {
        const limit = idx === 0 ? 3 : 2;
        const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
          q
        )}&format=json&srlimit=${limit}`;

        const response = await fetch(searchUrl, {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            'User-Agent': USER_AGENT,
          },
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });

        if (!response.ok) return;
        const data: any = await response.json();
        const searchResults = Array.isArray(data?.query?.search) ? data.query.search : [];
        for (const entry of searchResults) {
          if (typeof entry?.title === 'string' && entry.title.trim()) {
            titles.add(entry.title.trim());
          }
        }
      })
    );

    const uniqueTitles = Array.from(titles).slice(0, 4);
    if (uniqueTitles.length === 0) return [];

    const summaryResults = await Promise.allSettled(
      uniqueTitles.map(async (title): Promise<EvidenceItem | null> => {
        const slug = encodeURIComponent(title.replace(/ /g, '_'));
        const summaryUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`;

        const response = await fetch(summaryUrl, {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            'User-Agent': USER_AGENT,
          },
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });

        if (!response.ok) return null;
        const summary: any = await response.json();
        const extract = typeof summary?.extract === 'string' ? summary.extract.trim() : '';
        const description = typeof summary?.description === 'string' ? summary.description.trim() : '';
        const snippet = extract || description;
        if (!snippet) return null;

        const pageUrl =
          summary?.content_urls?.desktop?.page ||
          `https://en.wikipedia.org/wiki/${slug}`;

        return {
          source: 'Wikipedia',
          title: summary?.title || title,
          snippet: snippet.slice(0, 500),
          url: pageUrl,
          entityLabel: summary?.title || title,
          entityDescription: description || undefined,
        };
      })
    );

    return summaryResults
      .filter((r): r is PromiseFulfilledResult<EvidenceItem | null> => r.status === 'fulfilled')
      .map((r) => r.value)
      .filter((item): item is EvidenceItem => item !== null);
  }

  /**
   * Wikidata API search for concise factual entity descriptions.
   */
  static async queryWikidata(parsed: ParsedClaimEntities): Promise<EvidenceItem[]> {
    const entityQueries: string[] = [];
    if (parsed.subjectCandidate) entityQueries.push(parsed.subjectCandidate);
    if (parsed.roleOrPredicate && parsed.objectCandidate) {
      entityQueries.push(`${parsed.roleOrPredicate} of ${parsed.objectCandidate}`);
    }
    if (entityQueries.length === 0) {
      entityQueries.push(parsed.keywords.slice(0, 3).join(' ') || parsed.cleanedClaim);
    }

    const items: EvidenceItem[] = [];

    await Promise.allSettled(
      entityQueries.slice(0, 2).map(async (entity) => {
        const url = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(
          entity
        )}&language=en&format=json&limit=3`;

        const response = await fetch(url, {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            'User-Agent': USER_AGENT,
          },
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });

        if (!response.ok) return;
        const data: any = await response.json();
        const hits = Array.isArray(data?.search) ? data.search : [];

        for (const hit of hits) {
          if (typeof hit?.label === 'string' && typeof hit?.description === 'string' && hit.description.trim()) {
            items.push({
              source: 'Wikidata',
              title: `${hit.label} — ${hit.description}`,
              snippet: `${hit.label}: ${hit.description}`,
              url: hit.concepturi || `https://www.wikidata.org/wiki/${hit.id}`,
              entityLabel: hit.label,
              entityDescription: hit.description,
            });
          }
        }
      })
    );

    return items;
  }

  /**
   * GDELT Global News API for recent international reporting context.
   */
  static async queryGdelt(parsed: ParsedClaimEntities): Promise<EvidenceItem[]> {
    const queryTerms = parsed.keywords.slice(0, 4).join(' ').trim() || parsed.cleanedClaim;
    if (queryTerms.length < 2) return [];

    try {
      const url = `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(
        queryTerms
      )}&mode=ArtList&maxrecords=3&format=json`;

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': USER_AGENT,
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      if (!response.ok) return [];
      const data: any = await response.json();
      const articles = Array.isArray(data?.articles) ? data.articles : [];

      return articles
        .filter((art: any) => typeof art?.title === 'string' && typeof art?.url === 'string')
        .slice(0, 3)
        .map((art: any) => ({
          source: 'GDELT' as const,
          title: art.title.trim(),
          snippet: art.domain
            ? `News coverage from ${art.domain}${art.seendate ? ` (${String(art.seendate).slice(0, 8)})` : ''}.`
            : art.title.trim(),
          url: art.url,
          publisher: art.domain || undefined,
        }));
    } catch (err: any) {
      logger.warn(`GDELT source skipped: ${err?.message || 'Timeout/Error'}`);
      return [];
    }
  }

  /**
   * Optional Google Fact Check Tools API lookup when GOOGLE_FACT_CHECK_KEY or GOOGLE_KEY is configured.
   */
  static async queryGoogleFactCheck(claim: string): Promise<EvidenceItem[]> {
    const apiKey =
      process.env.GOOGLE_FACT_CHECK_KEY ||
      env.GOOGLE_FACT_CHECK_KEY ||
      process.env.GOOGLE_KEY ||
      env.GOOGLE_KEY;

    if (!apiKey) {
      return [];
    }

    try {
      const url = `https://factchecktools.googleapis.com/v1alpha1/claims:search?query=${encodeURIComponent(
        claim
      )}&key=${encodeURIComponent(apiKey)}&pageSize=3`;

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': USER_AGENT,
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      if (!response.ok) return [];
      const data: any = await response.json();
      const claims = Array.isArray(data?.claims) ? data.claims : [];
      const items: EvidenceItem[] = [];

      for (const claimObj of claims) {
        const reviews = Array.isArray(claimObj?.claimReview) ? claimObj.claimReview : [];
        for (const review of reviews) {
          if (typeof review?.url === 'string') {
            const publisher = review?.publisher?.name || 'Fact-Checker';
            const rating = review?.textualRating || 'Reviewed';
            items.push({
              source: 'Google Fact Check',
              title: review?.title || claimObj?.text || 'Fact Check Review',
              snippet: `${publisher} rated this claim "${rating}".${claimObj?.text ? ` Claim reviewed: "${claimObj.text}"` : ''}`,
              url: review.url,
              rating,
              publisher,
            });
          }
        }
      }

      return items.slice(0, 3);
    } catch (err: any) {
      logger.warn(`Google Fact Check API skipped: ${err?.message || 'Timeout/Error'}`);
      return [];
    }
  }
}
