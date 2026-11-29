import fs from 'fs';
import exifr from 'exifr';
import { Jimp, defaultFormats } from 'jimp';
import jsQR from 'jsqr';
import { RiskEngine, RiskResult, DetectionSignal } from '../risk/RiskEngine';
import { storageProvider } from '../storage/StorageProvider';
import { urlScanner, DomainIntelSummary } from './UrlScanner';
import { MediaForensics, MediaForensicsSummary } from './MediaForensics';
import { logger } from '../../config/logger';

export interface ExifForensicSummary {
  stripped: boolean;
  make?: string;
  model?: string;
  software?: string;
  creatorTool?: string;
  dateTimeOriginal?: string;
  hasGps: boolean;
  gps?: {
    latitude: number;
    longitude: number;
  };
  detectedSoftwareType: 'AI_GENERATOR' | 'EDITING_TOOL' | null;
}

export interface QrPayloadSummary {
  type: 'URL' | 'UPI' | 'TEXT';
  raw: string;
  url?: string;
  urlScanVerdict?: string;
  urlScanScore?: number;
  upi?: {
    pa: string | null;
    pn: string | null;
    am: string | null;
    tn: string | null;
    cu: string;
    mc: string | null;
  };
}

export interface ImageForensicMetadata {
  exif: ExifForensicSummary;
  qrPayload?: QrPayloadSummary;
  domainIntel?: DomainIntelSummary;
}

export type ImageScanResult = RiskResult & {
  mode: string;
  metadata?: ImageForensicMetadata;
};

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

const UPI_SCAM_KEYWORDS =
  /prize|winner|won|reward|lottery|refund|cashback|claim|receive|kyc|urgent|verify|suspended|blocked|fee|tax|customs|army|olx|helpdesk/i;

import { FakeNewsScanner, fakeNewsScanner } from './FakeNewsScanner';
export { FakeNewsScanner, fakeNewsScanner };

export class ImageScanner {
  public readonly mode = 'FORENSIC_QR';

  async scan(fileKeyOrPath: string): Promise<ImageScanResult> {
    const isStoredKey = await storageProvider.exists(fileKeyOrPath);
    let filePath = fileKeyOrPath;

    if (isStoredKey) {
      filePath = storageProvider.getFilePath
        ? storageProvider.getFilePath(fileKeyOrPath)
        : fileKeyOrPath;
    } else if (!fs.existsSync(fileKeyOrPath)) {
      throw new Error('File not found in storage');
    }

    try {
      const fileBuffer = isStoredKey
        ? await storageProvider.download(fileKeyOrPath)
        : await fs.promises.readFile(filePath);

      return await this.analyzeBufferOrPath(fileBuffer, isStoredKey ? filePath : fileKeyOrPath);
    } finally {
      if (isStoredKey) {
        try {
          await storageProvider.delete(fileKeyOrPath);
        } catch (cleanupErr: any) {
          logger.warn(`Failed to clean up temp image ${fileKeyOrPath}: ${cleanupErr.message}`);
        }
      }
    }
  }

  /**
   * Direct buffer/path forensic analyzer (useful for unit testing and internal callers).
   */
  async analyzeImage(input: Buffer | string): Promise<ImageScanResult> {
    const buffer = Buffer.isBuffer(input) ? input : await fs.promises.readFile(input);
    return this.analyzeBufferOrPath(buffer, input);
  }

  /**
   * Parses and evaluates a UPI payment URI (`upi://pay?...`) for quishing risks.
   */
  analyzeUpiUri(upiUri: string): { signals: DetectionSignal[]; qrPayload: QrPayloadSummary } {
    const signals: DetectionSignal[] = [];
    let pa: string | null = null;
    let pn: string | null = null;
    let am: string | null = null;
    let tn: string | null = null;
    let cu = 'INR';
    let mc: string | null = null;

    try {
      const parsed = new URL(upiUri);
      pa = parsed.searchParams.get('pa');
      pn = parsed.searchParams.get('pn');
      am = parsed.searchParams.get('am');
      tn = parsed.searchParams.get('tn');
      cu = parsed.searchParams.get('cu') || 'INR';
      mc = parsed.searchParams.get('mc');
    } catch {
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
      description:
        'UPI payment QR detected. Warning: Scanning a UPI QR code SENDS money — you never scan a QR code to receive funds.',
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
  evaluateExifMetadata(exifData: Record<string, any> | null | undefined): {
    signals: DetectionSignal[];
    exif: ExifForensicSummary;
  } {
    const signals: DetectionSignal[] = [];

    const meaningfulKeys = exifData
      ? Object.keys(exifData).filter((key) => !PNG_IHDR_ONLY_KEYS.has(key))
      : [];

    if (!exifData || meaningfulKeys.length === 0) {
      signals.push({
        category: 'METADATA_STRIPPED',
        confidence: 0.85,
        description:
          'Image metadata (EXIF/XMP) is stripped or absent. Common on messaging re-uploads (e.g., WhatsApp) and synthetic exports.',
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
    const primarySoftware =
      (typeof exifData.Software === 'string' && exifData.Software) ||
      (typeof exifData.CreatorTool === 'string' && exifData.CreatorTool) ||
      (typeof exifData.ProcessingSoftware === 'string' && exifData.ProcessingSoftware) ||
      undefined;

    let detectedSoftwareType: ExifForensicSummary['detectedSoftwareType'] = null;

    if (combinedSoftwareText) {
      if (AI_SOFTWARE_PATTERNS.some((pattern) => pattern.test(combinedSoftwareText))) {
        detectedSoftwareType = 'AI_GENERATOR';
        signals.push({
          category: 'AI_SYNTHETIC_SOFTWARE',
          confidence: 0.9,
          description: `AI generation signature found in metadata: "${primarySoftware || combinedSoftwareText.slice(0, 80)}".`,
          scoreImpact: 45,
        });
      } else if (EDITING_SOFTWARE_PATTERNS.some((pattern) => pattern.test(combinedSoftwareText))) {
        detectedSoftwareType = 'EDITING_TOOL';
        signals.push({
          category: 'EDITING_SOFTWARE',
          confidence: 0.85,
          description: `Image editing software tag detected in metadata: "${primarySoftware || combinedSoftwareText.slice(0, 80)}".`,
          scoreImpact: 35,
        });
      }
    }

    const hasGps =
      typeof exifData.latitude === 'number' &&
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

    const exif: ExifForensicSummary = {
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

  private async analyzeBufferOrPath(buffer: Buffer, exifrInput: Buffer | string): Promise<ImageScanResult> {
    const signals: DetectionSignal[] = [];

    // 1. EXIF / XMP Forensic Analysis
    let rawExif: Record<string, any> | undefined;
    try {
      rawExif = await exifr.parse(exifrInput as any, { xmp: true, gps: true, ihdr: false });
    } catch (exifErr: any) {
      logger.warn(`EXIF parsing skipped for image: ${exifErr.message}`);
    }

    const { signals: exifSignals, exif } = this.evaluateExifMetadata(rawExif);
    signals.push(...exifSignals);

    // 2. QR / Quishing Pixel Decoding
    let qrPayload: QrPayloadSummary | undefined;
    let qrDomainIntel: DomainIntelSummary | undefined;
    let decodedQrConfidence = 0.85;
    try {
      const bitmap = await this.decodeImageBitmap(buffer);
      const { data, width, height } = bitmap;
      const qrCode = jsQR(new Uint8ClampedArray(data), width, height, {
        inversionAttempts: 'attemptBoth',
      });

      if (qrCode && qrCode.data && qrCode.data.trim().length > 0) {
        decodedQrConfidence = 0.92;
        const rawPayload = qrCode.data.trim();

        if (/^upi:\/\/pay/i.test(rawPayload)) {
          const upiAnalysis = this.analyzeUpiUri(rawPayload);
          signals.push(...upiAnalysis.signals);
          qrPayload = upiAnalysis.qrPayload;
        } else if (/^(https?:\/\/|www\.)/i.test(rawPayload)) {
          const normalizedUrl = /^www\./i.test(rawPayload) ? `https://${rawPayload}` : rawPayload;
          const urlScan = await urlScanner.scan(normalizedUrl);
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
        } else {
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
    } catch (qrErr: any) {
      logger.warn(`QR pixel decoding skipped for image: ${qrErr.message}`);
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

    const risk = RiskEngine.calculateRisk(0, signals, decodedQrConfidence, 'IMAGE');

    if (qrPayload?.type === 'UPI' && risk.level !== 'DANGEROUS') {
      risk.recommendation =
        'Caution: UPI QR codes initiate outgoing payments only. Confirm payee name and amount before entering your UPI PIN.';
    } else if (exif.hasGps && risk.level === 'SAFE') {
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

  private async decodeImageBitmap(buffer: Buffer): Promise<{ data: Buffer; width: number; height: number }> {
    try {
      const image = await Jimp.read(buffer);
      return image.bitmap;
    } catch (err: any) {
      // Fallback for CJS environments (like Jest VM) where Jimp's dynamic import('file-type') is blocked
      const mime = this.detectMagicMime(buffer);
      if (!mime) throw err;
      for (const factory of defaultFormats) {
        const fmt = factory() as { mime: string; decode?: (b: Buffer) => Promise<any> | any };
        if (fmt.mime === mime && fmt.decode) {
          return await fmt.decode(buffer);
        }
      }
      throw err;
    }
  }

  private detectMagicMime(buffer: Buffer): string | null {
    if (buffer.length < 4) return null;
    if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return 'image/png';
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
    if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x38) return 'image/gif';
    if (buffer[0] === 0x42 && buffer[1] === 0x4d) return 'image/bmp';
    return null;
  }
}

export type MediaContainerScanResult = RiskResult & {
  mode: string;
  metadata?: {
    mediaForensics: MediaForensicsSummary;
  };
};

export class VideoScanner {
  public readonly mode = 'FORENSIC_VIDEO';

  async scan(fileKeyOrPath: string, declaredMime?: string): Promise<MediaContainerScanResult> {
    const isStoredKey = await storageProvider.exists(fileKeyOrPath);
    if (!isStoredKey && !fs.existsSync(fileKeyOrPath)) {
      throw new Error('File not found in storage');
    }

    try {
      const buffer = isStoredKey
        ? await storageProvider.download(fileKeyOrPath)
        : await fs.promises.readFile(fileKeyOrPath);

      return await this.analyzeBuffer(buffer, { declaredMime, fileName: fileKeyOrPath });
    } finally {
      if (isStoredKey) {
        try {
          await storageProvider.delete(fileKeyOrPath);
        } catch (cleanupErr: any) {
          logger.warn(`Failed to clean up temp video ${fileKeyOrPath}: ${cleanupErr.message}`);
        }
      }
    }
  }

  async analyzeBuffer(
    buffer: Buffer,
    options?: { declaredMime?: string; fileName?: string }
  ): Promise<MediaContainerScanResult> {
    const { signals, forensics } = await MediaForensics.analyzeMediaBuffer(buffer, 'VIDEO', options);
    const risk = RiskEngine.calculateRisk(0, signals, 0.86, 'VIDEO');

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

export class VoiceScanner {
  public readonly mode = 'FORENSIC_AUDIO';

  async scan(fileKeyOrPath: string, declaredMime?: string): Promise<MediaContainerScanResult> {
    const isStoredKey = await storageProvider.exists(fileKeyOrPath);
    if (!isStoredKey && !fs.existsSync(fileKeyOrPath)) {
      throw new Error('File not found in storage');
    }

    try {
      const buffer = isStoredKey
        ? await storageProvider.download(fileKeyOrPath)
        : await fs.promises.readFile(fileKeyOrPath);

      return await this.analyzeBuffer(buffer, { declaredMime, fileName: fileKeyOrPath });
    } finally {
      if (isStoredKey) {
        try {
          await storageProvider.delete(fileKeyOrPath);
        } catch (cleanupErr: any) {
          logger.warn(`Failed to clean up temp audio ${fileKeyOrPath}: ${cleanupErr.message}`);
        }
      }
    }
  }

  async analyzeBuffer(
    buffer: Buffer,
    options?: { declaredMime?: string; fileName?: string }
  ): Promise<MediaContainerScanResult> {
    const { signals, forensics } = await MediaForensics.analyzeMediaBuffer(buffer, 'VOICE', options);
    const risk = RiskEngine.calculateRisk(0, signals, 0.86, 'VOICE');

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

export const imageScanner = new ImageScanner();
export const videoScanner = new VideoScanner();
export const voiceScanner = new VoiceScanner();
