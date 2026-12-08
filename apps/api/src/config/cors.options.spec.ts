import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { Response } from 'express';
import request from 'supertest';
import { buildCorsOptions, CORS_EXPOSED_HEADERS } from './cors.options';

@Controller('cors-test')
class CorsTestController {
  @Get('rate-limited')
  rateLimited(@Res() res: Response) {
    res
      .status(HttpStatus.TOO_MANY_REQUESTS)
      .header('Retry-After', '42')
      .header('Retry-After-auth', '42')
      .header('Retry-After-refresh-token', '42')
      .header('Retry-After-default', '42')
      .json({ statusCode: 429 });
  }
}

describe('CORS configuration (cors.options.ts)', () => {
  it('exposes Retry-After and throttler headers while preserving existing CORS options', () => {
    const options = buildCorsOptions(
      'http://localhost:5173, https://admin.example.com',
    );

    expect(options).toEqual({
      origin: ['http://localhost:5173', 'https://admin.example.com'],
      methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
      credentials: true,
      allowedHeaders:
        'Content-Type,Accept,Authorization,X-Requested-With,Idempotency-Key,X-PM-Auth,X-Payment-Session',
      exposedHeaders: CORS_EXPOSED_HEADERS,
    });
    expect(options.exposedHeaders).toEqual(
      expect.arrayContaining([
        'Content-Disposition',
        'Retry-After',
        'Retry-After-refresh-token',
        'Retry-After-auth',
        'Retry-After-default',
      ]),
    );
  });

  it('sends Access-Control-Expose-Headers on 429 responses for allowed origins', async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [CorsTestController],
    }).compile();

    const app = moduleRef.createNestApplication<NestExpressApplication>();
    app.enableCors(buildCorsOptions('http://localhost:5173'));
    await app.init();

    try {
      const response = await request(app.getHttpServer())
        .get('/cors-test/rate-limited')
        .set('Origin', 'http://localhost:5173')
        .expect(HttpStatus.TOO_MANY_REQUESTS);

      const exposed = String(
        response.headers['access-control-expose-headers'] ?? '',
      )
        .split(',')
        .map((header) => header.trim());

      expect(exposed).toEqual(
        expect.arrayContaining([
          'Content-Disposition',
          'Retry-After',
          'Retry-After-refresh-token',
          'Retry-After-auth',
          'Retry-After-default',
        ]),
      );
      expect(response.headers['retry-after']).toBe('42');
    } finally {
      await app.close();
    }
  });
});
