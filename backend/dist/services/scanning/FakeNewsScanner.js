"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.fakeNewsScanner = exports.FakeNewsScanner = void 0;
const RiskEngine_1 = require("../risk/RiskEngine");
const FactCheckSources_1 = require("./FactCheckSources");
const GeminiAIProvider_1 = require("./GeminiAIProvider");
const ENTITY_ALIASES = {
    india: ['india', 'indian', 'bharat', 'new delhi'],
    russia: ['russia', 'russian', 'moscow', 'kremlin', 'russian federation'],
    usa: ['usa', 'u.s.', 'u.s.a.', 'united states', 'america', 'american', 'washington'],
    'united states': ['united states', 'usa', 'u.s.', 'america', 'american'],
    uk: ['uk', 'u.k.', 'united kingdom', 'britain', 'british', 'england', 'london'],
    'united kingdom': ['united kingdom', 'uk', 'britain', 'british', 'england'],
    china: ['china', 'chinese', 'beijing', "people's republic of china"],
    france: ['france', 'french', 'paris'],
    germany: ['germany', 'german', 'berlin'],
    japan: ['japan', 'japanese', 'tokyo'],
};
const MYTH_DEBUNK_REGEX = /\b(hoax|conspiracy theory|pseudoscientific|disproven|debunked|scientifically inaccurate|false claim|urban legend|common misconception|fictional)\b/i;
const FALSE_RATING_REGEX = /\b(false|fake|pants\s*on\s*fire|incorrect|fabricated|hoax|debunked|untrue|not\s*true|scam)\b/i;
const MISLEADING_RATING_REGEX = /\b(misleading|partly|altered|missing\s*context|out\s*of\s*context|exaggerated|unproven|half\s*true)\b/i;
const TRUE_RATING_REGEX = /^(true|mostly\s*true|accurate|correct|verified)$/i;
class FakeNewsScanner {
    geminiProvider;
    mode = 'LIVE_WEB_FACT_CHECK';
    constructor(geminiProvider = new GeminiAIProvider_1.GeminiAIProvider()) {
        this.geminiProvider = geminiProvider;
    }
    async scan(claim) {
        const parsedClaim = FactCheckSources_1.FactCheckSources.parseClaim(claim);
        const evidence = await FactCheckSources_1.FactCheckSources.gatherEvidence(claim);
        // Step 3: Attempt AI Grounded Verification when GOOGLE_KEY is configured
        const aiResult = await this.verifyWithGemini(parsedClaim, evidence);
        if (aiResult) {
            return aiResult;
        }
        // Step 4: Deterministic evidence-matching fallback when GOOGLE_KEY is absent or fails
        return this.verifyDeterministically(parsedClaim, evidence);
    }
    async verifyWithGemini(parsedClaim, evidence) {
        if (!process.env.GOOGLE_KEY) {
            return null;
        }
        const evidenceContext = evidence.length > 0
            ? evidence
                .map((item, idx) => `[${idx + 1}] Source: ${item.source}${item.publisher ? ` (${item.publisher})` : ''}\nTitle: ${item.title}${item.rating ? `\nFact-Check Rating: ${item.rating}` : ''}\nSnippet: ${item.snippet}\nURL: ${item.url}`)
                .join('\n\n')
            : 'No external web evidence items were retrieved.';
        const prompt = `You are ClarifyX's expert factual verification AI.
Evaluate the following user claim strictly against the retrieved live web evidence below and general established world facts.

Claim:
"""
${parsedClaim.cleanedClaim}
"""

Retrieved Live Web Evidence:
"""
${evidenceContext}
"""

You MUST reply with valid JSON only matching this exact schema:
{
  "truthStatus": "TRUE" | "FALSE" | "MISLEADING" | "UNVERIFIED",
  "riskScore": number (0-20 for TRUE, 45-65 for MISLEADING or UNVERIFIED, 80-98 for FALSE),
  "confidence": number (0 to 100),
  "explanation": string (clear 2-3 sentence explanation stating whether the claim is true/false and citing the actual true facts from the evidence),
  "signals": [
    {
      "category": "FACTUAL_CONTRADICTION" | "FACT_CHECK_DEBUNKED" | "MISLEADING_CONTEXT" | "UNVERIFIED_CLAIM" | "VERIFIED_SOURCE_MATCH",
      "confidence": number (0.0 to 1.0),
      "description": string,
      "scoreImpact": number
    }
  ]
}`;
        const aiResponse = await this.geminiProvider.generateJsonWithCascade(prompt);
        if (!aiResponse || !aiResponse.data) {
            return null;
        }
        const parsed = aiResponse.data;
        const validStatuses = ['TRUE', 'FALSE', 'MISLEADING', 'UNVERIFIED'];
        const truthStatus = validStatuses.includes(parsed.truthStatus)
            ? parsed.truthStatus
            : 'UNVERIFIED';
        let targetScore = typeof parsed.riskScore === 'number' ? parsed.riskScore : 50;
        if (truthStatus === 'TRUE')
            targetScore = Math.max(0, Math.min(20, targetScore));
        else if (truthStatus === 'FALSE')
            targetScore = Math.max(80, Math.min(98, targetScore));
        else
            targetScore = Math.max(45, Math.min(65, targetScore));
        const rawConfidence = typeof parsed.confidence === 'number' ? parsed.confidence : 85;
        const normalizedConfidence = rawConfidence > 1 ? Math.min(1, rawConfidence / 100) : Math.max(0, rawConfidence);
        const signals = Array.isArray(parsed.signals) && parsed.signals.length > 0
            ? parsed.signals.map((sig) => ({
                category: sig.category || 'FACT_CHECK_ANALYSIS',
                confidence: typeof sig.confidence === 'number' ? Math.min(1, Math.max(0, sig.confidence)) : normalizedConfidence,
                description: sig.description || parsed.explanation || 'Evaluated against retrieved web evidence.',
                scoreImpact: typeof sig.scoreImpact === 'number' ? sig.scoreImpact : 0,
            }))
            : [
                {
                    category: truthStatus === 'TRUE'
                        ? 'VERIFIED_SOURCE_MATCH'
                        : truthStatus === 'FALSE'
                            ? 'FACTUAL_CONTRADICTION'
                            : 'UNVERIFIED_CLAIM',
                    confidence: normalizedConfidence,
                    description: parsed.explanation || 'Claim evaluated against web sources.',
                    scoreImpact: targetScore,
                },
            ];
        const signalSum = signals.reduce((acc, s) => acc + s.scoreImpact, 0);
        const baseScore = targetScore - signalSum;
        const risk = RiskEngine_1.RiskEngine.calculateRisk(baseScore, signals, normalizedConfidence, 'FAKE_NEWS');
        const explanation = typeof parsed.explanation === 'string' && parsed.explanation.trim().length > 0
            ? parsed.explanation.trim()
            : risk.verdict;
        risk.verdict = explanation;
        if (truthStatus === 'FALSE') {
            risk.recommendation =
                'This claim contradicts verified sources. Do not share or act on this misinformation; review the cited evidence links.';
        }
        else if (truthStatus === 'TRUE') {
            risk.recommendation =
                'Claim aligns with retrieved factual sources. Review the cited references for full context.';
        }
        else {
            risk.recommendation =
                'Claim could not be conclusively verified or lacks context. Cross-check with primary official reporting before sharing.';
        }
        return {
            ...risk,
            mode: `${this.mode} (${aiResponse.model})`,
            metadata: {
                factCheck: {
                    truthStatus,
                    explanation,
                    sources: evidence,
                },
            },
        };
    }
    /**
     * Deterministic offline/no-key fact verification using retrieved Wikipedia, Wikidata, GDELT, and Google Fact Check evidence.
     */
    verifyDeterministically(parsedClaim, evidence) {
        // 1. Prioritize explicit Google Fact Check publisher ratings
        const factCheckHit = evidence.find((e) => e.source === 'Google Fact Check' && e.rating);
        if (factCheckHit && factCheckHit.rating) {
            const rating = factCheckHit.rating.trim();
            const publisher = factCheckHit.publisher || 'Independent Fact-Checker';
            if (FALSE_RATING_REGEX.test(rating)) {
                const explanation = `False. ${publisher} rated this claim "${rating}" (${factCheckHit.title}).`;
                return this.buildResult('FALSE', 88, 0.92, explanation, evidence, [
                    {
                        category: 'FACT_CHECK_DEBUNKED',
                        confidence: 0.92,
                        description: explanation,
                        scoreImpact: 88,
                    },
                ]);
            }
            if (MISLEADING_RATING_REGEX.test(rating)) {
                const explanation = `Misleading. ${publisher} rated this claim "${rating}" (${factCheckHit.title}).`;
                return this.buildResult('MISLEADING', 58, 0.85, explanation, evidence, [
                    {
                        category: 'MISLEADING_CONTEXT',
                        confidence: 0.85,
                        description: explanation,
                        scoreImpact: 58,
                    },
                ]);
            }
            if (TRUE_RATING_REGEX.test(rating)) {
                const explanation = `Verified. ${publisher} rated this claim "${rating}" (${factCheckHit.title}).`;
                return this.buildResult('TRUE', 10, 0.9, explanation, evidence, [
                    {
                        category: 'VERIFIED_SOURCE_MATCH',
                        confidence: 0.9,
                        description: explanation,
                        scoreImpact: 10,
                    },
                ]);
            }
        }
        const kbItems = evidence.filter((e) => e.source === 'Wikipedia' || e.source === 'Wikidata');
        // 2. Check for known myth / hoax / pseudoscience descriptions in Wikipedia
        const mythItem = kbItems.find((e) => e.source === 'Wikipedia' && MYTH_DEBUNK_REGEX.test(e.snippet));
        if (mythItem) {
            const summarySentence = this.firstSentences(mythItem.snippet, 2);
            const explanation = `False or debunked claim. Wikipedia (${mythItem.title}) reports: ${summarySentence}`;
            return this.buildResult('FALSE', 85, 0.88, explanation, evidence, [
                {
                    category: 'FACTUAL_CONTRADICTION',
                    confidence: 0.88,
                    description: explanation,
                    scoreImpact: 85,
                },
            ]);
        }
        // 3. Cross-check structured Subject + Role/Predicate + Object claims
        if (parsedClaim.subjectCandidate && parsedClaim.objectCandidate && kbItems.length > 0) {
            const subjectItems = this.findMatchingItems(kbItems, parsedClaim.subjectCandidate);
            const roleObjectPhrase = parsedClaim.roleOrPredicate && parsedClaim.roleOrPredicate !== 'location'
                ? `${parsedClaim.roleOrPredicate} of ${parsedClaim.objectCandidate}`
                : parsedClaim.objectCandidate;
            const objectItems = this.findMatchingItems(kbItems, roleObjectPhrase).length > 0
                ? this.findMatchingItems(kbItems, roleObjectPhrase)
                : this.findMatchingItems(kbItems, parsedClaim.objectCandidate);
            if (subjectItems.length > 0) {
                const subjectText = subjectItems.map((i) => `${i.title}. ${i.snippet}`).join(' ');
                const matchesObject = this.containsEntityOrAlias(subjectText, parsedClaim.objectCandidate);
                const roleWord = parsedClaim.roleOrPredicate === 'pm' ? 'prime minister' : parsedClaim.roleOrPredicate;
                const matchesRole = !roleWord ||
                    roleWord === 'location' ||
                    subjectText.toLowerCase().includes(roleWord);
                // Also inspect role/object page (e.g., "President of India") to see if it names a different person
                const objectText = objectItems.map((i) => `${i.title}. ${i.snippet}`).join(' ');
                const objectMentionsSubject = objectItems.length > 0 && this.containsSubjectTokens(objectText, parsedClaim.subjectCandidate);
                if (matchesObject && matchesRole && (objectItems.length === 0 || objectMentionsSubject || this.containsEntityOrAlias(subjectText, roleObjectPhrase))) {
                    const bestWiki = subjectItems.find((i) => i.source === 'Wikipedia') || subjectItems[0];
                    const factSentence = this.firstSentences(bestWiki.snippet, 2);
                    const explanation = `Verified against ${bestWiki.source} (${bestWiki.title}): ${factSentence}`;
                    return this.buildResult('TRUE', 12, 0.88, explanation, evidence, [
                        {
                            category: 'VERIFIED_SOURCE_MATCH',
                            confidence: 0.88,
                            description: explanation,
                            scoreImpact: 12,
                        },
                    ]);
                }
                if (!matchesObject || (objectItems.length > 0 && !objectMentionsSubject)) {
                    const bestSubject = subjectItems.find((i) => i.source === 'Wikidata') || subjectItems[0];
                    const bestSubjectWiki = subjectItems.find((i) => i.source === 'Wikipedia') || bestSubject;
                    const bestObjectWiki = objectItems.find((i) => i.source === 'Wikipedia') || objectItems[0];
                    const subjectFact = bestSubject.entityDescription
                        ? `${bestSubject.entityLabel || parsedClaim.subjectCandidate} is identified as "${bestSubject.entityDescription}"`
                        : this.firstSentences(bestSubjectWiki.snippet, 1);
                    const objectFact = bestObjectWiki
                        ? ` Meanwhile, ${bestObjectWiki.source} (${bestObjectWiki.title}) states: ${this.firstSentences(bestObjectWiki.snippet, 1)}`
                        : '';
                    const explanation = `False. Retrieved evidence contradicts the claim linking "${parsedClaim.subjectCandidate}" to "${parsedClaim.objectCandidate}": ${subjectFact}.${objectFact}`;
                    return this.buildResult('FALSE', 85, 0.87, explanation, evidence, [
                        {
                            category: 'FACTUAL_CONTRADICTION',
                            confidence: 0.87,
                            description: explanation,
                            scoreImpact: 85,
                        },
                    ]);
                }
            }
        }
        // 4. Death / alive claims (e.g., "PUTIN DEAD")
        if (parsedClaim.subjectCandidate &&
            parsedClaim.roleOrPredicate &&
            /dead|died|passed away|alive/.test(parsedClaim.roleOrPredicate)) {
            const subjectItems = this.findMatchingItems(kbItems, parsedClaim.subjectCandidate);
            const newsItems = evidence.filter((e) => e.source === 'GDELT');
            const newsConfirmsDeath = newsItems.some((n) => /\b(died|dead|death|passes away|passed away)\b/i.test(n.title));
            if (subjectItems.length > 0) {
                const bestWiki = subjectItems.find((i) => i.source === 'Wikipedia') || subjectItems[0];
                const wikiHasDeath = /\b(died|death)\b/i.test(bestWiki.snippet) ||
                    /\(\d{4}\s*[–-]\s*\d{4}\)/.test(bestWiki.snippet);
                if (/dead|died|passed away/.test(parsedClaim.roleOrPredicate)) {
                    if (wikiHasDeath || newsConfirmsDeath) {
                        const explanation = `Sources report death-related information for ${bestWiki.title}: ${this.firstSentences(bestWiki.snippet, 2)}`;
                        return this.buildResult('TRUE', 15, 0.8, explanation, evidence, [
                            {
                                category: 'VERIFIED_SOURCE_MATCH',
                                confidence: 0.8,
                                description: explanation,
                                scoreImpact: 15,
                            },
                        ]);
                    }
                    const explanation = `Unverified / likely false death claim. ${bestWiki.source} (${bestWiki.title}) lists the subject as living (${this.firstSentences(bestWiki.snippet, 1)}), and no corroborating death reports were found in recent news sources.`;
                    return this.buildResult('UNVERIFIED', 60, 0.82, explanation, evidence, [
                        {
                            category: 'UNVERIFIED_CLAIM',
                            confidence: 0.82,
                            description: explanation,
                            scoreImpact: 60,
                        },
                    ]);
                }
            }
        }
        // 5. General keyword corroboration across a single Wikipedia article
        if (parsedClaim.keywords.length >= 2) {
            const wikiItems = kbItems.filter((e) => e.source === 'Wikipedia');
            for (const item of wikiItems) {
                const haystack = `${item.title} ${item.snippet}`.toLowerCase();
                const matchedCount = parsedClaim.keywords.filter((kw) => haystack.includes(kw)).length;
                if (matchedCount >= Math.min(3, parsedClaim.keywords.length) && matchedCount / parsedClaim.keywords.length >= 0.75) {
                    const explanation = `Consistent with ${item.source} (${item.title}): ${this.firstSentences(item.snippet, 2)}`;
                    return this.buildResult('TRUE', 14, 0.78, explanation, evidence, [
                        {
                            category: 'VERIFIED_SOURCE_MATCH',
                            confidence: 0.78,
                            description: explanation,
                            scoreImpact: 14,
                        },
                    ]);
                }
            }
        }
        // 6. Insufficient or uncorroborated evidence
        const explanation = evidence.length > 0
            ? `Unverified. Retrieved ${evidence.length} web reference(s) (${Array.from(new Set(evidence.map((e) => e.source))).join(', ')}), but none conclusively corroborate or verify the exact claim.`
            : 'Unverified. No corroborating evidence was found across Wikipedia, Wikidata, GDELT news, or Fact-Check databases.';
        return this.buildResult('UNVERIFIED', 55, 0.65, explanation, evidence, [
            {
                category: 'UNVERIFIED_CLAIM',
                confidence: 0.65,
                description: explanation,
                scoreImpact: 55,
            },
        ]);
    }
    buildResult(truthStatus, targetScore, confidence, explanation, evidence, signals) {
        const signalSum = signals.reduce((sum, s) => sum + s.scoreImpact, 0);
        const baseScore = targetScore - signalSum;
        const risk = RiskEngine_1.RiskEngine.calculateRisk(baseScore, signals, confidence, 'FAKE_NEWS');
        risk.verdict = explanation;
        if (truthStatus === 'FALSE') {
            risk.recommendation =
                'This claim contradicts verified factual sources. Do not share or rely on it; inspect the cited references above.';
        }
        else if (truthStatus === 'TRUE') {
            risk.recommendation =
                'Claim aligns with verified reference sources. Check the linked citations for full context.';
        }
        else {
            risk.recommendation =
                'Insufficient corroboration found. Verify through primary official reporting before forwarding this claim.';
        }
        return {
            ...risk,
            mode: this.mode,
            metadata: {
                factCheck: {
                    truthStatus,
                    explanation,
                    sources: evidence,
                },
            },
        };
    }
    findMatchingItems(items, phrase) {
        const tokens = phrase
            .toLowerCase()
            .split(/\s+/)
            .filter((t) => t.length > 2 && !['the', 'of', 'in', 'and'].includes(t));
        if (tokens.length === 0)
            return [];
        return items.filter((item) => {
            const target = `${item.title} ${item.entityLabel || ''}`.toLowerCase();
            return tokens.every((tok) => target.includes(tok));
        });
    }
    containsSubjectTokens(text, subject) {
        const lower = text.toLowerCase();
        const tokens = subject
            .toLowerCase()
            .split(/\s+/)
            .filter((t) => t.length > 2);
        return tokens.length > 0 && tokens.every((t) => lower.includes(t));
    }
    containsEntityOrAlias(text, entity) {
        const lowerText = text.toLowerCase();
        const cleanEntity = entity.toLowerCase().trim();
        const aliases = ENTITY_ALIASES[cleanEntity] || [cleanEntity];
        return aliases.some((alias) => {
            const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            return new RegExp(`\\b${escaped}\\b`, 'i').test(lowerText);
        });
    }
    firstSentences(text, count) {
        const sentences = text.match(/[^.!?]+[.!?]+/g);
        if (!sentences || sentences.length === 0) {
            return text.slice(0, 240);
        }
        return sentences.slice(0, count).join(' ').trim();
    }
}
exports.FakeNewsScanner = FakeNewsScanner;
exports.fakeNewsScanner = new FakeNewsScanner();
