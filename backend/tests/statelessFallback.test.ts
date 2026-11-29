import request from 'supertest';
import app, { ensureDatabase } from '../src/app';
import { sequelize, setDbAvailable } from '../src/config/database';

describe('Stateless Serverless Fallback Mode (DB Offline)', () => {
  const originalFetch = global.fetch;

  beforeAll(async () => {
    await ensureDatabase();
  });

  beforeEach(() => {
    setDbAvailable(false);
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ query: { search: [] }, search: [], articles: [], events: [] }),
    } as any);
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  afterAll(async () => {
    await sequelize.close();
  });

  it('returns guest analyst session on GET /api/v1/auth/me without DB', async () => {
    const res = await request(app).get('/api/v1/auth/me');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.email).toBeDefined();
  });

  it('executes all 3 text scan types (URL, MESSAGE, FAKE_NEWS) and stores in memory', async () => {
    const urlRes = await request(app)
      .post('/api/v1/scans')
      .send({ scanType: 'URL', input: 'http://bit.ly/123@login.com' });
    expect(urlRes.status).toBe(201);
    expect(urlRes.body.data.status).toBe('COMPLETED');
    expect(urlRes.body.data.result.data.level).toBe('DANGEROUS');

    const msgRes = await request(app)
      .post('/api/v1/scans')
      .send({ scanType: 'MESSAGE', input: 'Urgent! Verify your account OTP password immediately.' });
    expect(msgRes.status).toBe(201);
    expect(msgRes.body.data.status).toBe('COMPLETED');
    expect(msgRes.body.data.result.data.level).toBe('DANGEROUS');

    const newsRes = await request(app)
      .post('/api/v1/scans')
      .send({ scanType: 'FAKE_NEWS', input: 'Breaking unverified claim' });
    expect(newsRes.status).toBe(201);
    expect(newsRes.body.data.status).toBe('COMPLETED');
    expect(newsRes.body.data.result.data.mode).toContain('LIVE_WEB_FACT_CHECK');
  });

  it('executes all 3 media scan types (IMAGE, VIDEO, VOICE) cleanly without DB', async () => {
    const fakeJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
    const imgRes = await request(app)
      .post('/api/v1/scans/media')
      .field('scanType', 'IMAGE')
      .attach('file', fakeJpeg, { filename: 'sample.jpg', contentType: 'image/jpeg' });
    expect(imgRes.status).toBe(201);
    expect(imgRes.body.data.status).toBe('COMPLETED');
    expect(imgRes.body.data.result.data.mode).toBe('FORENSIC_QR');

    const validMp4Header = Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
    const vidRes = await request(app)
      .post('/api/v1/scans/media')
      .field('scanType', 'VIDEO')
      .attach('file', validMp4Header, { filename: 'clip.mp4', contentType: 'video/mp4' });
    expect(vidRes.status).toBe(201);
    expect(vidRes.body.data.status).toBe('COMPLETED');
    expect(vidRes.body.data.result.data.mode).toBe('FORENSIC_VIDEO');

    const validWebmHeader = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x01, 0x00, 0x00, 0x00]);
    const voiceRes = await request(app)
      .post('/api/v1/scans/media')
      .field('scanType', 'VOICE')
      .attach('file', validWebmHeader, { filename: 'voice.webm', contentType: 'audio/webm' });
    expect(voiceRes.status).toBe(201);
    expect(voiceRes.body.data.status).toBe('COMPLETED');
    expect(voiceRes.body.data.result.data.mode).toBe('FORENSIC_AUDIO');
  });

  it('returns 200 array on GET /api/v1/scans instead of 500 when DB is offline', async () => {
    const res = await request(app).get('/api/v1/scans');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThan(0);
  });
});
