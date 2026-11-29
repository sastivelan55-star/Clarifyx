"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MediaForensics = void 0;
const crypto_1 = __importDefault(require("crypto"));
const path_1 = __importDefault(require("path"));
const env_1 = require("../../config/env");
const logger_1 = require("../../config/logger");
const AI_MEDIA_GENERATORS = [
    { name: 'Runway', pattern: /\brunway(?:ml)?\b/i },
    { name: 'Sora', pattern: /(?:^|[\s/:=._"'-])sora(?:$|[\s/:=._"'-])/i },
    { name: 'Pika', pattern: /(?:^|[\s/:=._"'-])pika(?:labs)?(?:$|[\s/:=._"'-])/i },
    { name: 'Kling', pattern: /(?:^|[\s/:=._"'-])kling(?:ai)?(?:$|[\s/:=._"'-])/i },
    { name: 'Luma', pattern: /(?:^|[\s/:=._"'-])luma(?:labs|dream)?(?:$|[\s/:=._"'-])/i },
    { name: 'HeyGen', pattern: /\bheygen\b/i },
    { name: 'D-ID', pattern: /\bd-id\b/i },
    { name: 'Synthesia', pattern: /\bsynthesia\b/i },
    { name: 'ElevenLabs', pattern: /\belevenlabs\b/i },
    { name: 'PlayHT', pattern: /\bplay\.?ht\b/i },
    { name: 'Murf', pattern: /(?:^|[\s/:=._"'-])murf(?:\.?ai)?(?:$|[\s/:=._"'-])/i },
    { name: 'Coqui', pattern: /\bcoqui\b/i },
    { name: 'Bark', pattern: /(?:^|[\s/:=._"'-])bark(?:$|[\s/:=._"'-])/i },
    { name: 'Tortoise', pattern: /\btortoise(?:-?tts)?\b/i },
    { name: 'OpenAI', pattern: /\bopenai\b/i },
    { name: 'C2PA', pattern: /\bc2pa\b/i },
];
const REENCODER_SIGNATURES = [
    { name: 'FFmpeg (Lavf)', pattern: /\bLav[fc]\d*/i },
    { name: 'HandBrake', pattern: /\bHandBrake\b/i },
    { name: 'Adobe Premiere', pattern: /\bAdobe Premiere\b/i },
    { name: 'After Effects', pattern: /\bAfter Effects\b/i },
    { name: 'CapCut', pattern: /\bCapCut\b/i },
    { name: 'DaVinci Resolve', pattern: /\bDaVinci Resolve\b/i },
    { name: 'Audacity', pattern: /\bAudacity\b/i },
];
const MIME_TO_FORMAT_IDS = {
    'video/mp4': ['MP4'],
    'video/quicktime': ['MP4'],
    'video/webm': ['WEBM'],
    'audio/webm': ['WEBM'],
    'audio/wav': ['WAV'],
    'audio/wave': ['WAV'],
    'audio/x-wav': ['WAV'],
    'audio/mpeg': ['MP3'],
    'audio/mp3': ['MP3'],
    'audio/ogg': ['OGG'],
    'video/ogg': ['OGG'],
};
const EXT_TO_FORMAT_IDS = {
    '.mp4': ['MP4'],
    '.mov': ['MP4'],
    '.m4a': ['MP4'],
    '.webm': ['WEBM'],
    '.mkv': ['WEBM'],
    '.wav': ['WAV'],
    '.mp3': ['MP3'],
    '.ogg': ['OGG'],
    '.oga': ['OGG'],
    '.ogv': ['OGG'],
};
class MediaForensics {
    /**
     * Pure-Node binary magic-byte identification for video and audio containers.
     */
    static detectContainerFormat(buffer) {
        if (buffer.length >= 8) {
            const boxType = buffer.subarray(4, 8).toString('ascii');
            if (['ftyp', 'moov', 'mdat', 'free', 'wide', 'skip'].includes(boxType)) {
                const brand = buffer.length >= 12 ? buffer.subarray(8, 12).toString('ascii') : '';
                if (brand === 'qt  ') {
                    return { formatId: 'MP4', label: 'QuickTime / MOV (ISOBMFF)' };
                }
                return { formatId: 'MP4', label: 'MP4 / ISOBMFF Container' };
            }
        }
        if (buffer.length >= 4 &&
            buffer[0] === 0x1a &&
            buffer[1] === 0x45 &&
            buffer[2] === 0xdf &&
            buffer[3] === 0xa3) {
            return { formatId: 'WEBM', label: 'WebM / Matroska (EBML)' };
        }
        if (buffer.length >= 12 &&
            buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
            buffer.subarray(8, 12).toString('ascii') === 'WAVE') {
            return { formatId: 'WAV', label: 'WAV (RIFF/WAVE)' };
        }
        if (buffer.length >= 4 && buffer.subarray(0, 4).toString('ascii') === 'OggS') {
            return { formatId: 'OGG', label: 'OGG (OggS Container)' };
        }
        if ((buffer.length >= 3 && buffer.subarray(0, 3).toString('ascii') === 'ID3') ||
            (buffer.length >= 2 && buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0)) {
            return { formatId: 'MP3', label: 'MP3 (ID3 / MPEG Audio)' };
        }
        // Non-media formats that indicate spoofing if uploaded as audio/video
        if (buffer.length >= 4 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
            return { formatId: 'OTHER', label: 'PNG Image (Non-Media)' };
        }
        if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
            return { formatId: 'OTHER', label: 'JPEG Image (Non-Media)' };
        }
        if (buffer.length >= 4 && buffer.subarray(0, 4).toString('ascii') === '%PDF') {
            return { formatId: 'OTHER', label: 'PDF Document (Non-Media)' };
        }
        if (buffer.length >= 2 && buffer.subarray(0, 2).toString('ascii') === 'MZ') {
            return { formatId: 'OTHER', label: 'PE Executable (MZ)' };
        }
        if (buffer.length >= 4 && buffer.subarray(0, 4).toString('ascii') === 'PK\x03\x04') {
            return { formatId: 'OTHER', label: 'ZIP / Archive' };
        }
        return { formatId: 'UNKNOWN', label: 'Unrecognized / Raw Binary' };
    }
    /**
     * Scans the first 64KB and last 64KB of the media buffer for printable ASCII metadata & encoder tags.
     */
    static extractEncoderTags(buffer) {
        const CHUNK = 65536;
        const head = buffer.subarray(0, Math.min(CHUNK, buffer.length));
        const tail = buffer.length > CHUNK
            ? buffer.subarray(Math.max(CHUNK, buffer.length - CHUNK))
            : Buffer.alloc(0);
        const combinedText = [head.toString('latin1'), tail.toString('latin1')].join('\n');
        const printableRuns = combinedText.match(/[ -~]{4,}/g) || [];
        const searchableMetadata = printableRuns.join('\n');
        const aiTags = new Set();
        const reencoderTags = new Set();
        for (const sig of AI_MEDIA_GENERATORS) {
            if (sig.pattern.test(searchableMetadata)) {
                aiTags.add(sig.name);
            }
        }
        for (const sig of REENCODER_SIGNATURES) {
            if (sig.pattern.test(searchableMetadata)) {
                reencoderTags.add(sig.name);
            }
        }
        const aiList = Array.from(aiTags);
        const reencList = Array.from(reencoderTags);
        return {
            aiTags: aiList,
            reencoderTags: reencList,
            allTags: [...aiList, ...reencList],
        };
    }
    /**
     * Optional Hugging Face Inference API check when HUGGINGFACE_API_KEY is configured.
     */
    static async runHuggingFaceInference(buffer, mediaType, declaredMime) {
        const apiKey = process.env.HUGGINGFACE_API_KEY || env_1.env.HUGGINGFACE_API_KEY;
        if (!apiKey || buffer.length === 0) {
            return null;
        }
        // Audio deepfake classification or video deepfake endpoint
        const endpoint = mediaType === 'VOICE'
            ? 'https://router.huggingface.co/hf-inference/models/MelodyMachine/Deepfake-audio-detection-V2'
            : 'https://router.huggingface.co/hf-inference/models/Wvolf/ViT_Deepfake_Detection';
        try {
            const payloadSlice = buffer.length > 5 * 1024 * 1024 ? buffer.subarray(0, 5 * 1024 * 1024) : buffer;
            const response = await fetch(endpoint, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${apiKey}`,
                    'Content-Type': declaredMime || 'application/octet-stream',
                },
                body: new Uint8Array(payloadSlice),
                signal: AbortSignal.timeout(6000),
            });
            if (!response.ok) {
                logger_1.logger.warn(`Hugging Face inference returned HTTP ${response.status}`);
                return null;
            }
            const data = await response.json();
            const predictions = Array.isArray(data)
                ? Array.isArray(data[0])
                    ? data[0]
                    : data
                : [];
            const syntheticHit = predictions.find((p) => typeof p?.label === 'string' &&
                typeof p?.score === 'number' &&
                /\b(fake|spoof|synthetic|deepfake|ai|generated)\b/i.test(p.label));
            if (!syntheticHit || syntheticHit.score < 0.7) {
                return null;
            }
            const probPct = Math.round(syntheticHit.score * 100);
            return {
                inference: {
                    provider: 'Hugging Face Inference API',
                    syntheticProbability: syntheticHit.score,
                    label: syntheticHit.label,
                },
                signal: {
                    category: 'AI_DEEPFAKE_INFERENCE',
                    confidence: syntheticHit.score,
                    description: `Hugging Face deepfake classifier flagged "${syntheticHit.label}" with ${probPct}% synthetic probability.`,
                    scoreImpact: 45,
                },
            };
        }
        catch (err) {
            logger_1.logger.warn(`Hugging Face deepfake inference skipped: ${err?.message || 'Timeout/Error'}`);
            return null;
        }
    }
    /**
     * Performs complete pure-Node binary, container, and optional AI inference analysis.
     */
    static async analyzeMediaBuffer(buffer, mediaType, options) {
        const signals = [];
        const sha256 = crypto_1.default.createHash('sha256').update(buffer).digest('hex');
        const detected = this.detectContainerFormat(buffer);
        const declaredMime = options?.declaredMime?.toLowerCase();
        const ext = options?.fileName ? path_1.default.extname(options.fileName).toLowerCase() : '';
        let expectedFormats;
        if (declaredMime && MIME_TO_FORMAT_IDS[declaredMime]) {
            expectedFormats = MIME_TO_FORMAT_IDS[declaredMime];
        }
        else if (ext && EXT_TO_FORMAT_IDS[ext]) {
            expectedFormats = EXT_TO_FORMAT_IDS[ext];
        }
        const mimeMatched = expectedFormats
            ? expectedFormats.includes(detected.formatId)
            : detected.formatId !== 'OTHER' && detected.formatId !== 'UNKNOWN';
        if (!mimeMatched) {
            const claimed = declaredMime || ext || mediaType.toLowerCase();
            signals.push({
                category: 'MIME_SPOOFING_DETECTED',
                confidence: 0.95,
                description: `Binary file signature (${detected.label}) does not match declared media type (${claimed}). Potential extension/MIME spoofing.`,
                scoreImpact: 45,
            });
        }
        const { aiTags, reencoderTags, allTags } = this.extractEncoderTags(buffer);
        if (aiTags.length > 0) {
            signals.push({
                category: 'AI_SYNTHETIC_METADATA',
                confidence: 0.9,
                description: `AI media generator signature(s) embedded in container metadata: ${aiTags.join(', ')}.`,
                scoreImpact: 40,
            });
        }
        if (reencoderTags.length > 0) {
            signals.push({
                category: 'MEDIA_REENCODED',
                confidence: 0.8,
                description: `Media re-encoding or post-processing tool detected (${reencoderTags.join(', ')}); container metadata may have been re-muxed.`,
                scoreImpact: 15,
            });
        }
        const hfResult = await this.runHuggingFaceInference(buffer, mediaType, declaredMime);
        if (hfResult) {
            signals.push(hfResult.signal);
        }
        if (signals.length === 0) {
            signals.push({
                category: mediaType === 'VOICE' ? 'AUDIO_CONTAINER_VERIFIED' : 'VIDEO_CONTAINER_VERIFIED',
                confidence: 0.85,
                description: `Container signature (${detected.label}) matches declared type with no AI generator or spoofing signatures detected.`,
                scoreImpact: 0,
            });
        }
        return {
            signals,
            forensics: {
                detectedFormat: detected.label,
                mimeMatched,
                declaredMime: declaredMime || undefined,
                encoderTags: allTags,
                aiTagsDetected: aiTags,
                reencoderTagsDetected: reencoderTags,
                fileSizeBytes: buffer.length,
                sha256,
                ...(hfResult ? { aiInference: hfResult.inference } : {}),
            },
        };
    }
}
exports.MediaForensics = MediaForensics;
