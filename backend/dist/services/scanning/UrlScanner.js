"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.urlScanner = exports.UrlScanner = void 0;
const RiskEngine_1 = require("../risk/RiskEngine");
const env_1 = require("../../config/env");
const logger_1 = require("../../config/logger");
const CacheService_1 = require("../cache/CacheService");
const RDAP_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const MULTI_PART_TLDS = new Set([
    'co.uk',
    'org.uk',
    'ac.uk',
    'co.in',
    'org.in',
    'net.in',
    'gov.in',
    'ac.in',
    'com.au',
    'net.au',
    'org.au',
    'co.jp',
    'co.nz',
    'com.br',
]);
const RESERVED_DOMAINS = new Set([
    'localhost',
    'example.com',
    'example.org',
    'example.net',
]);
const RESERVED_SUFFIXES = ['.localhost', '.local', '.internal', '.arpa', '.example', '.invalid', '.test'];
class UrlScanner {
    mode = 'HEURISTIC';
    /**
     * Extracts a public registrable root domain for RDAP lookups.
     * Returns null for IP literals, localhost, and private/reserved domains to uphold strict SSRF safety.
     */
    extractRootDomain(hostname) {
        const cleanHost = hostname.toLowerCase().replace(/\.$/, '').trim();
        if (!cleanHost)
            return null;
        // Skip IPv4 and IPv6 literals
        if (/^\d{1,3}(\.\d{1,3}){3}$/.test(cleanHost) || cleanHost.startsWith('[') || cleanHost.includes(':')) {
            return null;
        }
        // Skip single-label hosts and reserved/internal domains
        if (!cleanHost.includes('.') || RESERVED_DOMAINS.has(cleanHost)) {
            return null;
        }
        if (RESERVED_SUFFIXES.some((suffix) => cleanHost.endsWith(suffix))) {
            return null;
        }
        const parts = cleanHost.split('.').filter(Boolean);
        if (parts.length < 2)
            return null;
        if (parts.length >= 3) {
            const lastTwo = parts.slice(-2).join('.');
            if (MULTI_PART_TLDS.has(lastTwo)) {
                return parts.slice(-3).join('.');
            }
        }
        return parts.slice(-2).join('.');
    }
    /**
     * Queries rdap.org for domain registration date with a strict 3-second timeout.
     * Fails gracefully on timeouts or errors without blocking the scan.
     */
    async checkRdapDomainAge(domain) {
        const cacheKey = `rdap:${domain.toLowerCase()}`;
        const cached = CacheService_1.apiCache.get(cacheKey);
        if (cached) {
            return cached;
        }
        try {
            const response = await fetch(`https://rdap.org/domain/${encodeURIComponent(domain)}`, {
                method: 'GET',
                headers: {
                    Accept: 'application/rdap+json, application/json',
                    'User-Agent': 'ClarifyX-ThreatIntel/2.0',
                },
                signal: AbortSignal.timeout(3000),
            });
            if (!response.ok) {
                logger_1.logger.warn(`RDAP lookup returned HTTP ${response.status} for domain ${domain}`);
                return null;
            }
            const data = await response.json();
            const events = Array.isArray(data?.events) ? data.events : [];
            const regEvent = events.find((ev) => typeof ev?.eventAction === 'string' &&
                ev.eventAction.toLowerCase() === 'registration' &&
                typeof ev?.eventDate === 'string');
            if (!regEvent) {
                return null;
            }
            const registeredDate = new Date(regEvent.eventDate);
            if (Number.isNaN(registeredDate.getTime())) {
                return null;
            }
            const ageMs = Date.now() - registeredDate.getTime();
            const domainAgeDays = Math.max(0, Math.floor(ageMs / (1000 * 60 * 60 * 24)));
            const registeredIso = registeredDate.toISOString();
            const signals = [];
            if (domainAgeDays < 30) {
                signals.push({
                    category: 'NEWLY_REGISTERED_DOMAIN',
                    confidence: 0.9,
                    description: `Domain "${domain}" was registered only ${domainAgeDays} day(s) ago (${registeredIso.slice(0, 10)}) — common in newly spun-up phishing campaigns.`,
                    scoreImpact: 30,
                });
            }
            else if (domainAgeDays <= 90) {
                signals.push({
                    category: 'RECENTLY_REGISTERED_DOMAIN',
                    confidence: 0.85,
                    description: `Domain "${domain}" was recently registered ${domainAgeDays} days ago (${registeredIso.slice(0, 10)}).`,
                    scoreImpact: 15,
                });
            }
            const rdapPayload = {
                signals,
                domainIntel: {
                    domain,
                    domainAgeDays,
                    registeredAt: registeredIso,
                },
            };
            CacheService_1.apiCache.set(cacheKey, rdapPayload, RDAP_CACHE_TTL_MS);
            return rdapPayload;
        }
        catch (err) {
            logger_1.logger.warn(`RDAP domain age check skipped for ${domain}: ${err?.message || 'Timeout/Network error'}`);
            return null;
        }
    }
    /**
     * Queries Google Safe Browsing v4 threatMatches:find when GOOGLE_SAFE_BROWSING_KEY is configured.
     */
    async checkSafeBrowsing(targetUrl) {
        const apiKey = process.env.GOOGLE_SAFE_BROWSING_KEY || env_1.env.GOOGLE_SAFE_BROWSING_KEY;
        if (!apiKey) {
            return null;
        }
        try {
            const response = await fetch(`https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${encodeURIComponent(apiKey)}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    client: {
                        clientId: 'clarifyx-soc',
                        clientVersion: '2.0.0',
                    },
                    threatInfo: {
                        threatTypes: [
                            'MALWARE',
                            'SOCIAL_ENGINEERING',
                            'UNWANTED_SOFTWARE',
                            'POTENTIALLY_HARMFUL_APPLICATION',
                        ],
                        platformTypes: ['ANY_PLATFORM'],
                        threatEntryTypes: ['URL'],
                        threatEntries: [{ url: targetUrl }],
                    },
                }),
                signal: AbortSignal.timeout(3000),
            });
            if (!response.ok) {
                logger_1.logger.warn(`Google Safe Browsing API returned HTTP ${response.status}`);
                return null;
            }
            const data = await response.json();
            const matches = Array.isArray(data?.matches) ? data.matches : [];
            if (matches.length === 0) {
                return [];
            }
            const threatTypes = Array.from(new Set(matches.map((m) => m.threatType).filter(Boolean))).join(', ');
            return [
                {
                    category: 'SAFE_BROWSING_MATCH',
                    confidence: 0.98,
                    description: `URL flagged by Google Safe Browsing threat intelligence (${threatTypes || 'THREAT_MATCH'}).`,
                    scoreImpact: 75,
                },
            ];
        }
        catch (err) {
            logger_1.logger.warn(`Google Safe Browsing lookup skipped: ${err?.message || 'Timeout/Network error'}`);
            return null;
        }
    }
    async scan(url) {
        const signals = [];
        const baseScore = 5; // Start with baseline
        let domainIntel;
        try {
            const parsedUrl = new URL(url);
            const lowerHost = parsedUrl.hostname.toLowerCase();
            const lowerHref = url.toLowerCase();
            // Static SSRF-safe heuristics (never connects to target URL)
            if (parsedUrl.protocol !== 'https:') {
                signals.push({
                    category: 'SECURITY',
                    confidence: 1.0,
                    description: 'Connection is not encrypted (HTTP).',
                    scoreImpact: 20,
                });
            }
            if (/\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}/.test(lowerHost)) {
                signals.push({
                    category: 'OBSFUCATION',
                    confidence: 0.9,
                    description: 'IP address used instead of a domain name.',
                    scoreImpact: 25,
                });
            }
            if (/login|verify|account|signin|secure|auth|billing/.test(lowerHref)) {
                signals.push({
                    category: 'PHISHING',
                    confidence: 0.8,
                    description: 'Credential or account verification keywords found in URL.',
                    scoreImpact: 20,
                });
            }
            if (/bit\.ly|tinyurl|t\.co|goo\.gl|ow\.ly|is\.gd/.test(lowerHost)) {
                signals.push({
                    category: 'OBSFUCATION',
                    confidence: 1.0,
                    description: 'URL shortener hides the final destination.',
                    scoreImpact: 15,
                });
            }
            if ((lowerHost.match(/-/g) || []).length > 3) {
                signals.push({
                    category: 'PHISHING',
                    confidence: 0.7,
                    description: 'Excessive hyphens in domain name.',
                    scoreImpact: 15,
                });
            }
            if (parsedUrl.username || parsedUrl.password || url.includes('@')) {
                signals.push({
                    category: 'OBSFUCATION',
                    confidence: 1.0,
                    description: 'Authentication credentials embedded in URL (@ symbol).',
                    scoreImpact: 30,
                });
            }
            // Live SSRF-safe Threat Intelligence Lookups (RDAP + optional Safe Browsing)
            const rootDomain = this.extractRootDomain(lowerHost);
            const [rdapResult, safeBrowsingSignals] = await Promise.all([
                rootDomain ? this.checkRdapDomainAge(rootDomain) : Promise.resolve(null),
                this.checkSafeBrowsing(url),
            ]);
            if (rdapResult) {
                signals.push(...rdapResult.signals);
                domainIntel = rdapResult.domainIntel;
            }
            if (safeBrowsingSignals && safeBrowsingSignals.length > 0) {
                signals.push(...safeBrowsingSignals);
                if (domainIntel) {
                    domainIntel.safeBrowsingMatch = true;
                }
                else if (rootDomain) {
                    domainIntel = {
                        domain: rootDomain,
                        domainAgeDays: null,
                        registeredAt: null,
                        safeBrowsingMatch: true,
                    };
                }
            }
            if (signals.length === 0) {
                signals.push({
                    category: 'SAFE',
                    confidence: 0.8,
                    description: 'No obvious heuristic phishing indicators found.',
                    scoreImpact: 0,
                });
            }
            const risk = RiskEngine_1.RiskEngine.calculateRisk(baseScore, signals, 0.85, 'URL');
            return {
                ...risk,
                mode: this.mode,
                ...(domainIntel ? { metadata: { domainIntel } } : {}),
            };
        }
        catch (e) {
            // Malformed URL
            signals.push({
                category: 'MALFORMED',
                confidence: 1.0,
                description: 'Invalid or malformed URL format.',
                scoreImpact: 50,
            });
            const risk = RiskEngine_1.RiskEngine.calculateRisk(baseScore, signals, 1.0, 'URL');
            return { ...risk, mode: this.mode };
        }
    }
}
exports.UrlScanner = UrlScanner;
exports.urlScanner = new UrlScanner();
