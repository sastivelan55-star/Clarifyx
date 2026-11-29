import request from 'supertest';
import app from '../src/app';

describe('Health API', () => {
  it('should return health status with X-Request-Id and zero DEMO_MODE/NOT_IMPLEMENTED scanners', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBeDefined();
    expect(res.body.success).toBe(true);
    expect(res.body.status).toBe('healthy');
    const modes = Object.values(res.body.services.scanners);
    expect(modes).not.toContain('DEMO_MODE');
    expect(modes).not.toContain('NOT_IMPLEMENTED');
  });
});
