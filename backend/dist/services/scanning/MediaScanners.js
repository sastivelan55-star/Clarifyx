"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.voiceScanner = exports.videoScanner = exports.imageScanner = exports.VoiceScanner = exports.VideoScanner = exports.ImageScanner = exports.fakeNewsScanner = exports.FakeNewsScanner = void 0;
const fs_1 = __importDefault(require("fs"));
const exifr_1 = __importDefault(require("exifr"));
const jimp_1 = require("jimp");
const jsqr_1 = __importDefault(require("jsqr"));
const RiskEngine_1 = require("../risk/RiskEngine");
const StorageProvider_1 = require("../storage/StorageProvider");
const UrlScanner_1 = require("./UrlScanner");
const MediaForensics_1 = require("./MediaForensics");
const logger_1 = require("../../config/logger");
const PNG_IHDR_ONLY_KEYS = new Set([
    'ImageWidth',
    'ImageHeight',
    'BitDepth',
    'ColorType',
    'Compression',
    'Filter',
    'Interlace',
]);
const AI_SOFTWARE_PATTERNS = [
    /midjourney/i,
    /stable\s*diffusion/i,
    /comfyui/i,
    /automatic1111/i,
    /dall-?e/i,
    /firefly/i,
    /leonardo\.ai/i,
    /novelai/i,
    /bing image creator/i,
    /imagen/i,
    /flux/i,
    /ai\s*generated/i,
    /c2pa/i,
];
const EDITING_SOFTWARE_PATTERNS = [
    /photoshop/i,
    /lightroom/i,
    /gimp/i,
    /canva/i,
    /illustrator/i,
    /affinity/i,
    /snapseed/i,
    /picsart/i,
    /faceapp/i,
    /facetune/i,
    /remini/i,
];
const UPI_SCAM_KEYWORDS = /prize|winner|won|reward|lottery|refund|cashback|claim|receive|kyc|urgent|verify|suspended|blocked|fee|tax|customs|army|olx|helpdesk/i;
const FakeNewsScanner_1 = require("./FakeNewsScanner");
Object.defineProperty(exports, "FakeNewsScanner", { enumerable: true, get: function () { return FakeNewsScanner_1.FakeNewsScanner; } });
Object.defineProperty(exports, "fakeNewsScanner", { enumerable: true, get: function () { return FakeNewsScanner_1.fakeNewsScanner; } });
class ImageScanner {
    mode = 'FORENSIC_QR';
    async scan(fileKeyOrPath) {
        const isStoredKey = await StorageProvider_1.storageProvider.exists(fileKeyOrPath);
        let filePath = fileKeyOrPath;
        if (isStoredKey) {
            filePath = StorageProvider_1.storageProvider.getFilePath
                ? StorageProvider_1.storageProvider.getFilePath(fileKeyOrPath)
                : fileKeyOrPath;
        }
        else if (!fs_1.default.existsSync(fileKeyOrPath)) {
            throw new Error('File not found in storage');
        }
        try {
            const fileBuffer = isStoredKey
                ? await StorageProvider_1.storageProvider.download(fileKeyOrPath)
                : await fs_1.default.promises.readFile(filePath);
            return await this.analyzeBufferOrPath(fileBuffer, isStoredKey ? filePath : fileKeyOrPath);
        }
        finally {
            if (isStoredKey) {
                try {
                    await StorageProvider_1.storageProvider.delete(fileKeyOrPath);
                }
                catch (cleanupErr) {
                    logger_1.logger.warn(`Failed to clean up temp image ${fileKeyOrPath}: ${cleanupErr.message}`);
                }
            }
        }
    }
    /**
     * Direct buffer/path forensic analyzer (useful for unit testing and internal callers).
     */
    async analyzeImage(input) {
        const buffer = Buffer.isBuffer(input) ? input : await fs_1.default.promises.readFile(input);
        return this.analyzeBufferOrPath(buffer, input);
    }
    /**
     * Parses and evaluates a UPI payment URI (`upi://pay?...`) for quishing risks.
     */
    analyzeUpiUri(upiUri) {
        const signals = [];
        let pa = null;
        let pn = null;
        let am = null;
        let tn = null;
        let cu = 'INR';
        let mc = null;
        try {
            const parsed = new URL(upiUri);
            pa = parsed.searchParams.get('pa');
            pn = parsed.searchParams.get('pn');
            am = parsed.searchParams.get('am');
            tn = parsed.searchParams.get('tn');
            cu = parsed.searchParams.get('cu') || 'INR';
            mc = parsed.searchParams.get('mc');
        }
        catch {
            signals.push({
                category: 'UPI_MALFORMED',
                confidence: 0.9,
                description: 'Malformed UPI payment URI embedded in QR code.',
                scoreImpact: 35,
            });
        }
        signals.push({
            category: 'UPI_QR_PAYMENT',
            confidence: 1.0,
            description: 'UPI payment QR detected. Warning: Scanning a UPI QR code SENDS money — you never scan a QR code to receive funds.',
            scoreImpact: 25,
        });
        const combinedText = `${tn || ''} ${pn || ''}`.trim();
        if (combinedText && UPI_SCAM_KEYWORDS.test(combinedText)) {
            signals.push({
                category: 'UPI_SCAM_PATTERN',
                confidence: 0.9,
                description: `Suspicious scam/social-engineering wording detected in UPI payment note or payee name ("${combinedText}").`,
                scoreImpact: 35,
            });
        }
        if (am) {
            const numericAmount = Number(am);
            if (!Number.isNaN(numericAmount) && numericAmount > 0) {
                const isHighAmount = numericAmount >= 5000;
                signals.push({
                    category: 'UPI_PREFILLED_AMOUNT',
                    confidence: 0.95,
                    description: isHighAmount
                        ? `Unusually high pre-filled transfer amount detected (${cu} ${numericAmount.toLocaleString()}). Verify recipient before authorizing PIN.`
                        : `QR code contains a pre-filled payment amount (${cu} ${numericAmount}).`,
                    scoreImpact: isHighAmount ? 30 : 15,
                });
            }
        }
        if (pa && !mc) {
            signals.push({
                category: 'UPI_UNVERIFIED_MERCHANT',
                confidence: 0.75,
                description: `Payee VPA (${pa}) lacks a verified Merchant Category Code (mc); funds go to an unverified or personal account.`,
                scoreImpact: 10,
            });
        }
        return {
            signals,
            qrPayload: {
                type: 'UPI',
                raw: upiUri,
                upi: { pa, pn, am, tn, cu, mc },
            },
        };
    }
    /**
     * Evaluates extracted EXIF/XMP metadata for AI tools, editing software, stripped tags, and GPS leaks.
     */
    evaluateExifMetadata(exifData) {
        const signals = [];
        const meaningfulKeys = exifData
            ? Object.keys(exifData).filter((key) => !PNG_IHDR_ONLY_KEYS.has(key))
            : [];
        if (!exifData || meaningfulKeys.length === 0) {
            signals.push({
                category: 'METADATA_STRIPPED',
                confidence: 0.85,
                description: 'Image metadata (EXIF/XMP) is stripped or absent. Common on messaging re-uploads (e.g., WhatsApp) and synthetic exports.',
                scoreImpact: 0,
            });
            return {
                signals,
                exif: {
                    stripped: true,
                    hasGps: false,
                    detectedSoftwareType: null,
                },
            };
        }
        const softwareCandidates = [
            exifData.Software,
            exifData.CreatorTool,
            exifData.ProcessingSoftware,
            exifData.HistorySoftwareAgent,
            exifData.ImageDescription,
            exifData.UserComment,
            exifData.Description,
            exifData.parameters,
        ]
            .filter((val) => typeof val === 'string' && val.trim().length > 0)
            .map((val) => String(val).trim());
        const combinedSoftwareText = softwareCandidates.join(' | ');
        const primarySoftware = (typeof exifData.Software === 'string' && exifData.Software) ||
            (typeof exifData.CreatorTool === 'string' && exifData.CreatorTool) ||
            (typeof exifData.ProcessingSoftware === 'string' && exifData.ProcessingSoftware) ||
            undefined;
        let detectedSoftwareType = null;
        if (combinedSoftwareText) {
            if (AI_SOFTWARE_PATTERNS.some((pattern) => pattern.test(combinedSoftwareText))) {
                detectedSoftwareType = 'AI_GENERATOR';
                signals.push({
                    category: 'AI_SYNTHETIC_SOFTWARE',
                    confidence: 0.9,
                    description: `AI generation signature found in metadata: "${primarySoftware || combinedSoftwareText.slice(0, 80)}".`,
                    scoreImpact: 45,
                });
            }
            else if (EDITING_SOFTWARE_PATTERNS.some((pattern) => pattern.test(combinedSoftwareText))) {
                detectedSoftwareType = 'EDITING_TOOL';
                signals.push({
                    category: 'EDITING_SOFTWARE',
                    confidence: 0.85,
                    description: `Image editing software tag detected in metadata: "${primarySoftware || combinedSoftwareText.slice(0, 80)}".`,
                    scoreImpact: 35,
                });
            }
        }
        const hasGps = typeof exifData.latitude === 'number' &&
            !Number.isNaN(exifData.latitude) &&
            typeof exifData.longitude === 'number' &&
            !Number.isNaN(exifData.longitude);
        if (hasGps) {
            signals.push({
                category: 'PRIVACY_EXIF_GPS',
                confidence: 1.0,
                description: `Embedded GPS coordinates detected (${exifData.latitude.toFixed(4)}, ${exifData.longitude.toFixed(4)}). Strip EXIF metadata before sharing publicly.`,
                scoreImpact: 10,
            });
        }
        const exif = {
            stripped: false,
            make: typeof exifData.Make === 'string' ? exifData.Make : undefined,
            model: typeof exifData.Model === 'string' ? exifData.Model : undefined,
            software: primarySoftware,
            creatorTool: typeof exifData.CreatorTool === 'string' ? exifData.CreatorTool : undefined,
            dateTimeOriginal: exifData.DateTimeOriginal ? String(exifData.DateTimeOriginal) : undefined,
            hasGps,
            gps: hasGps ? { latitude: exifData.latitude, longitude: exifData.longitude } : undefined,
            detectedSoftwareType,
        };
        return { signals, exif };
    }
    async analyzeBufferOrPath(buffer, exifrInput) {
        const signals = [];
        // 1. EXIF / XMP Forensic Analysis
        let rawExif;
        try {
            rawExif = await exifr_1.default.parse(exifrInput, { xmp: true, gps: true, ihdr: false });
        }
        catch (exifErr) {
            logger_1.logger.warn(`EXIF parsing skipped for image: ${exifErr.message}`);
        }
        const { signals: exifSignals, exif } = this.evaluateExifMetadata(rawExif);
        signals.push(...exifSignals);
        // 2. QR / Quishing Pixel Decoding
        let qrPayload;
        let qrDomainIntel;
        let decodedQrConfidence = 0.85;
        try {
            const bitmap = await this.decodeImageBitmap(buffer);
            const { data, width, height } = bitmap;
            const qrCode = (0, jsqr_1.default)(new Uint8ClampedArray(data), width, height, {
                inversionAttempts: 'attemptBoth',
            });
            if (qrCode && qrCode.data && qrCode.data.trim().length > 0) {
                decodedQrConfidence = 0.92;
                const rawPayload = qrCode.data.trim();
                if (/^upi:\/\/pay/i.test(rawPayload)) {
                    const upiAnalysis = this.analyzeUpiUri(rawPayload);
                    signals.push(...upiAnalysis.signals);
                    qrPayload = upiAnalysis.qrPayload;
                }
                else if (/^(https?:\/\/|www\.)/i.test(rawPayload)) {
                    const normalizedUrl = /^www\./i.test(rawPayload) ? `https://${rawPayload}` : rawPayload;
                    const urlScan = await UrlScanner_1.urlScanner.scan(normalizedUrl);
                    qrDomainIntel = urlScan.metadata?.domainIntel;
                    for (const sig of urlScan.indicators) {
                        signals.push({
                            ...sig,
                            category: sig.category === 'SAFE' ? 'QR_URL_SAFE' : `QR_${sig.category}`,
                            description: `[Decoded QR URL] ${sig.description}`,
                        });
                    }
                    qrPayload = {
                        type: 'URL',
                        raw: rawPayload,
                        url: normalizedUrl,
                        urlScanVerdict: urlScan.level,
                        urlScanScore: urlScan.score,
                    };
                }
                else {
                    signals.push({
                        category: 'QR_DETECTED',
                        confidence: 0.9,
                        description: `QR code detected with text payload: "${rawPayload.slice(0, 100)}${rawPayload.length > 100 ? '...' : ''}".`,
                        scoreImpact: 5,
                    });
                    qrPayload = {
                        type: 'TEXT',
                        raw: rawPayload,
                    };
                }
            }
        }
        catch (qrErr) {
            logger_1.logger.warn(`QR pixel decoding skipped for image: ${qrErr.message}`);
            decodedQrConfidence = 0.7;
        }
        if (signals.length === 0) {
            signals.push({
                category: 'IMAGE_FORENSICS',
                confidence: 0.85,
                description: 'No editing software signatures, GPS leaks, or malicious QR codes detected.',
                scoreImpact: 0,
            });
        }
        const risk = RiskEngine_1.RiskEngine.calculateRisk(0, signals, decodedQrConfidence, 'IMAGE');
        if (qrPayload?.type === 'UPI' && risk.level !== 'DANGEROUS') {
            risk.recommendation =
                'Caution: UPI QR codes initiate outgoing payments only. Confirm payee name and amount before entering your UPI PIN.';
        }
        else if (exif.hasGps && risk.level === 'SAFE') {
            risk.recommendation =
                'No malicious threats found, but GPS location metadata is embedded. Strip EXIF metadata before sharing this image publicly.';
        }
        return {
            ...risk,
            mode: this.mode,
            metadata: {
                exif,
                ...(qrPayload ? { qrPayload } : {}),
                ...(qrDomainIntel ? { domainIntel: qrDomainIntel } : {}),
            },
        };
    }
    async decodeImageBitmap(buffer) {
        try {
            const image = await jimp_1.Jimp.read(buffer);
            return image.bitmap;
        }
        catch (err) {
            // Fallback for CJS environments (like Jest VM) where Jimp's dynamic import('file-type') is blocked
            const mime = this.detectMagicMime(buffer);
            if (!mime)
                throw err;
            for (const factory of jimp_1.defaultFormats) {
                const fmt = factory();
                if (fmt.mime === mime && fmt.decode) {
                    return await fmt.decode(buffer);
                }
            }
            throw err;
        }
    }
    detectMagicMime(buffer) {
        if (buffer.length < 4)
            return null;
        if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47)
            return 'image/png';
        if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff)
            return 'image/jpeg';
        if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x38)
            return 'image/gif';
        if (buffer[0] === 0x42 && buffer[1] === 0x4d)
            return 'image/bmp';
        return null;
    }
}
exports.ImageScanner = ImageScanner;
class VideoScanner {
    mode = 'FORENSIC_VIDEO';
    async scan(fileKeyOrPath, declaredMime) {
        const isStoredKey = await StorageProvider_1.storageProvider.exists(fileKeyOrPath);
        if (!isStoredKey && !fs_1.default.existsSync(fileKeyOrPath)) {
            throw new Error('File not found in storage');
        }
        try {
            const buffer = isStoredKey
                ? await StorageProvider_1.storageProvider.download(fileKeyOrPath)
                : await fs_1.default.promises.readFile(fileKeyOrPath);
            return await this.analyzeBuffer(buffer, { declaredMime, fileName: fileKeyOrPath });
        }
        finally {
            if (isStoredKey) {
                try {
                    await StorageProvider_1.storageProvider.delete(fileKeyOrPath);
                }
                catch (cleanupErr) {
                    logger_1.logger.warn(`Failed to clean up temp video ${fileKeyOrPath}: ${cleanupErr.message}`);
                }
            }
        }
    }
    async analyzeBuffer(buffer, options) {
        const { signals, forensics } = await MediaForensics_1.MediaForensics.analyzeMediaBuffer(buffer, 'VIDEO', options);
        const risk = RiskEngine_1.RiskEngine.calculateRisk(0, signals, 0.86, 'VIDEO');
        if (risk.level === 'SAFE' && forensics.reencoderTagsDetected.length > 0) {
            risk.recommendation =
                'File matches its declared container, though re-encoding signatures were detected. Verify source origin if chain-of-custody matters.';
        }
        return {
            ...risk,
            mode: this.mode,
            metadata: {
                mediaForensics: forensics,
            },
        };
    }
}
exports.VideoScanner = VideoScanner;
class VoiceScanner {
    mode = 'FORENSIC_AUDIO';
    async scan(fileKeyOrPath, declaredMime) {
        const isStoredKey = await StorageProvider_1.storageProvider.exists(fileKeyOrPath);
        if (!isStoredKey && !fs_1.default.existsSync(fileKeyOrPath)) {
            throw new Error('File not found in storage');
        }
        try {
            const buffer = isStoredKey
                ? await StorageProvider_1.storageProvider.download(fileKeyOrPath)
                : await fs_1.default.promises.readFile(fileKeyOrPath);
            return await this.analyzeBuffer(buffer, { declaredMime, fileName: fileKeyOrPath });
        }
        finally {
            if (isStoredKey) {
                try {
                    await StorageProvider_1.storageProvider.delete(fileKeyOrPath);
                }
                catch (cleanupErr) {
                    logger_1.logger.warn(`Failed to clean up temp audio ${fileKeyOrPath}: ${cleanupErr.message}`);
                }
            }
        }
    }
    async analyzeBuffer(buffer, options) {
        const { signals, forensics } = await MediaForensics_1.MediaForensics.analyzeMediaBuffer(buffer, 'VOICE', options);
        const risk = RiskEngine_1.RiskEngine.calculateRisk(0, signals, 0.86, 'VOICE');
        if (risk.level === 'SAFE' && forensics.reencoderTagsDetected.length > 0) {
            risk.recommendation =
                'Audio container is valid, though post-processing/re-encoding tags were detected. Confirm speaker identity out-of-band for sensitive requests.';
        }
        return {
            ...risk,
            mode: this.mode,
            metadata: {
                mediaForensics: forensics,
            },
        };
    }
}
exports.VoiceScanner = VoiceScanner;
exports.imageScanner = new ImageScanner();
exports.videoScanner = new VideoScanner();
exports.voiceScanner = new VoiceScanner();
