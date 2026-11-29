"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.GeminiAIProvider = void 0;
const https_1 = __importDefault(require("https"));
const MessageScanner_1 = require("./MessageScanner");
class GeminiAIProvider {
    mode = 'GEMINI_AI';
    apiKey;
    fallbackModels = [
        'gemini-3.1-flash-lite',
        'gemini-3.7-flash',
        'gemini-3.5-flash'
    ];
    heuristicFallback = new MessageScanner_1.HeuristicMessageProvider();
    constructor(apiKey) {
        this.apiKey = apiKey || process.env.GOOGLE_KEY || '';
    }
    async analyze(text) {
        if (!this.apiKey) {
            console.warn('[GeminiAIProvider] No GOOGLE_KEY detected. Falling back to Heuristics.');
            return this.heuristicFallback.analyze(text);
        }
        const prompt = `You are an expert cybersecurity and anti-phishing AI for ClarifyX.
Analyze the following text or message for malicious threats, scams, phishing, social engineering, credential harvesting, or fake news:
"""
${text}
"""

You MUST reply with valid JSON only in this exact schema:
{
  "score": number (0 to 100),
  "level": "SAFE" | "SUSPICIOUS" | "DANGEROUS",
  "verdict": string (one-sentence human readable executive summary of the verdict),
  "confidence": number (between 0.0 and 1.0),
  "recommendation": string (actionable advice for the user),
  "indicators": [
    {
      "category": "PHISHING" | "SOCIAL_ENGINEERING" | "CREDENTIAL_THEFT" | "FINANCIAL_FRAUD" | "OBSFUCATION" | "SAFE",
      "confidence": number (0.0 to 1.0),
      "description": string (clear explanation of why this was flagged),
      "scoreImpact": number
    }
  ]
}`;
        const data = JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
                responseMimeType: 'application/json'
            }
        });
        const result = await this.generateJsonWithCascade(prompt);
        if (result) {
            const parsed = result.data;
            return {
                signals: parsed.indicators || [],
                baseScore: typeof parsed.score === 'number' ? parsed.score : 5,
                confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0.95,
                mode: `${this.mode} (${result.model})`
            };
        }
        console.warn('[GeminiAIProvider] All Gemini models exhausted. Falling back to Heuristic provider.');
        return this.heuristicFallback.analyze(text);
    }
    /**
     * Reusable Gemini model cascade returning parsed JSON output or null if unavailable/failed.
     */
    async generateJsonWithCascade(prompt) {
        const activeKey = this.apiKey || process.env.GOOGLE_KEY || '';
        if (!activeKey) {
            return null;
        }
        const payload = JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
                responseMimeType: 'application/json'
            }
        });
        for (const model of this.fallbackModels) {
            try {
                const aiResponse = await this.queryGemini(model, payload, activeKey);
                const parsed = JSON.parse(aiResponse);
                return { data: parsed, model };
            }
            catch (err) {
                console.warn(`[GeminiAIProvider] Model ${model} failed: ${err.message}. Trying next fallback...`);
            }
        }
        return null;
    }
    queryGemini(model, data, keyOverride) {
        const activeKey = keyOverride || this.apiKey;
        return new Promise((resolve, reject) => {
            const req = https_1.default.request(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${activeKey}`, {
                method: 'POST',
                timeout: 6000,
                headers: {
                    'Content-Type': 'application/json',
                    'Content-Length': Buffer.byteLength(data)
                }
            }, res => {
                let body = '';
                res.on('data', chunk => (body += chunk));
                res.on('end', () => {
                    try {
                        const json = JSON.parse(body);
                        if (json.candidates && json.candidates[0]?.content?.parts?.[0]?.text) {
                            resolve(json.candidates[0].content.parts[0].text);
                        }
                        else {
                            reject(new Error(json.error?.message || `HTTP ${res.statusCode}: ${body}`));
                        }
                    }
                    catch (e) {
                        reject(new Error(`Failed to parse response: ${body}`));
                    }
                });
            });
            req.on('timeout', () => {
                req.destroy(new Error('Gemini API request timed out'));
            });
            req.on('error', reject);
            req.write(data);
            req.end();
        });
    }
}
exports.GeminiAIProvider = GeminiAIProvider;
