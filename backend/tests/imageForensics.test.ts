import { Jimp } from 'jimp';
import { imageScanner } from '../src/services/scanning/MediaScanners';
import { RiskEngine } from '../src/services/risk/RiskEngine';
import { storageProvider } from '../src/services/storage/StorageProvider';

describe('Image Forensics & QR/Quishing Scanner', () => {
  describe('EXIF & XMP Metadata Evaluation', () => {
    it('flags AI generation software tags as suspicious', () => {
      const { signals, exif } = imageScanner.evaluateExifMetadata({
        Software: 'ComfyUI / Stable Diffusion XL',
        Make: 'Synthetic',
      });

      expect(exif.stripped).toBe(false);
      expect(exif.detectedSoftwareType).toBe('AI_GENERATOR');
      expect(signals.some((s) => s.category === 'AI_SYNTHETIC_SOFTWARE')).toBe(true);

      const risk = RiskEngine.calculateRisk(0, signals, 0.9);
      expect(risk.level).toBe('SUSPICIOUS');
    });

    it('flags image editing software tags like Photoshop', () => {
      const { signals, exif } = imageScanner.evaluateExifMetadata({
        CreatorTool: 'Adobe Photoshop 25.0 (Windows)',
      });

      expect(exif.detectedSoftwareType).toBe('EDITING_TOOL');
      expect(signals.some((s) => s.category === 'EDITING_SOFTWARE')).toBe(true);

      const risk = RiskEngine.calculateRisk(0, signals, 0.85);
      expect(risk.level).toBe('SUSPICIOUS');
    });

    it('emits a low-impact GPS privacy warning when coordinates are embedded', () => {
      const { signals, exif } = imageScanner.evaluateExifMetadata({
        Make: 'Apple',
        Model: 'iPhone 15 Pro',
        latitude: 12.9716,
        longitude: 77.5946,
      });

      expect(exif.hasGps).toBe(true);
      expect(exif.gps).toEqual({ latitude: 12.9716, longitude: 77.5946 });
      const gpsSignal = signals.find((s) => s.category === 'PRIVACY_EXIF_GPS');
      expect(gpsSignal).toBeDefined();
      expect(gpsSignal!.scoreImpact).toBeLessThan(35);

      const risk = RiskEngine.calculateRisk(0, signals, 0.9);
      expect(risk.level).toBe('SAFE');
    });

    it('notes stripped metadata without falsely marking image as DANGEROUS', () => {
      const { signals, exif } = imageScanner.evaluateExifMetadata(undefined);

      expect(exif.stripped).toBe(true);
      expect(signals.some((s) => s.category === 'METADATA_STRIPPED')).toBe(true);

      const risk = RiskEngine.calculateRisk(0, signals, 0.85);
      expect(risk.level).toBe('SAFE');
      expect(risk.score).toBe(0);
    });
  });

  describe('UPI QR Quishing Analysis', () => {
    it('parses legitimate merchant UPI URIs and warns that scanning sends money', () => {
      const upiUri = 'upi://pay?pa=cafe@okicici&pn=Corner%20Cafe&am=120&tn=Espresso&mc=5812&cu=INR';
      const { signals, qrPayload } = imageScanner.analyzeUpiUri(upiUri);

      expect(qrPayload.type).toBe('UPI');
      expect(qrPayload.upi).toEqual({
        pa: 'cafe@okicici',
        pn: 'Corner Cafe',
        am: '120',
        tn: 'Espresso',
        cu: 'INR',
        mc: '5812',
      });
      expect(signals.some((s) => s.category === 'UPI_QR_PAYMENT')).toBe(true);
      expect(signals.some((s) => s.category === 'UPI_SCAM_PATTERN')).toBe(false);
      expect(signals.some((s) => s.category === 'UPI_UNVERIFIED_MERCHANT')).toBe(false);
    });

    it('flags suspicious scam keywords, high pre-filled amounts, and unverified personal VPAs as DANGEROUS', () => {
      const scamUri = 'upi://pay?pa=helpdesk99@okaxis&pn=Lottery%20Winner&am=15000&tn=Claim%20Cashback%20Reward';
      const { signals, qrPayload } = imageScanner.analyzeUpiUri(scamUri);

      expect(qrPayload.upi?.pa).toBe('helpdesk99@okaxis');
      expect(qrPayload.upi?.am).toBe('15000');
      expect(signals.some((s) => s.category === 'UPI_QR_PAYMENT')).toBe(true);
      expect(signals.some((s) => s.category === 'UPI_SCAM_PATTERN')).toBe(true);
      expect(signals.some((s) => s.category === 'UPI_PREFILLED_AMOUNT')).toBe(true);
      expect(signals.some((s) => s.category === 'UPI_UNVERIFIED_MERCHANT')).toBe(true);

      const risk = RiskEngine.calculateRisk(0, signals, 0.92);
      expect(risk.level).toBe('DANGEROUS');
      expect(risk.score).toBeGreaterThanOrEqual(70);
    });
  });

  describe('Pixel Pipeline, QR URL Routing & Temp Cleanup', () => {
    it('analyzes a clean PNG buffer end-to-end and cleans up stored temp files', async () => {
      const img = new Jimp({ width: 64, height: 64, color: 0xffffffff });
      const pngBuffer = await img.getBuffer('image/png');

      const key = await storageProvider.upload(pngBuffer, '.png');
      expect(await storageProvider.exists(key)).toBe(true);

      const result = await imageScanner.scan(key);

      expect(result.mode).toBe('FORENSIC_QR');
      expect(result.level).toBe('SAFE');
      expect(result.metadata?.exif.stripped).toBe(true);
      expect(await storageProvider.exists(key)).toBe(false);
    });

    it('routes decoded QR URLs through UrlScanner and merges phishing signals', async () => {
      await jest.isolateModulesAsync(async () => {
        jest.doMock('jsqr', () => ({
          __esModule: true,
          default: () => ({ data: 'http://bit.ly/123@login.com' }),
        }));

        const { ImageScanner } = await import('../src/services/scanning/MediaScanners');
        const isolatedScanner = new ImageScanner();
        const img = new Jimp({ width: 64, height: 64, color: 0xffffffff });
        const pngBuffer = await img.getBuffer('image/png');

        const result = await isolatedScanner.analyzeImage(pngBuffer);

        expect(result.level).toBe('DANGEROUS');
        expect(result.metadata?.qrPayload?.type).toBe('URL');
        expect(result.metadata?.qrPayload?.url).toBe('http://bit.ly/123@login.com');
        expect(result.indicators.some((i) => i.category.startsWith('QR_'))).toBe(true);
      });
    });
  });
});
