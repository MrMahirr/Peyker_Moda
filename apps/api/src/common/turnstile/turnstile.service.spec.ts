import { ExecutionContext, ForbiddenException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import {
  TURNSTILE_ACTION_CHECKOUT,
  TURNSTILE_ACTION_TRACK,
  TURNSTILE_OPTIONS_KEY,
  TURNSTILE_SITEVERIFY_URL,
  TURNSTILE_VERIFICATION_FAILED_CODE,
  TURNSTILE_VERIFICATION_FAILED_MESSAGE,
} from './turnstile.constants';
import { TurnstileGuard } from './turnstile.guard';
import { TurnstileService } from './turnstile.service';

describe('TurnstileService & TurnstileGuard', () => {
  const originalFetch = global.fetch;

  const createConfigService = (values: Record<string, unknown>) =>
    ({
      get: jest.fn((key: string) => values[key]),
    }) as unknown as ConfigService;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  describe('TurnstileService', () => {
    it('logs a single startup warning and skips verification when secret is unset outside production', async () => {
      const warnSpy = jest
        .spyOn(Logger.prototype, 'warn')
        .mockImplementation(() => undefined);
      const fetchMock = jest.fn();
      global.fetch = fetchMock as unknown as typeof fetch;

      const service = new TurnstileService(
        createConfigService({
          'app.nodeEnv': 'development',
          'app.turnstileSecretKey': '',
          'app.storefrontUrl': 'https://peykermoda.com',
        }),
      );

      expect(warnSpy).toHaveBeenCalledTimes(1);
      expect(service.isConfigured()).toBe(false);

      const first = await service.verify(
        undefined,
        '203.0.113.10',
        TURNSTILE_ACTION_CHECKOUT,
      );
      const second = await service.verify(
        '',
        '203.0.113.11',
        TURNSTILE_ACTION_TRACK,
      );

      expect(first).toEqual({ success: true, skipped: true });
      expect(second).toEqual({ success: true, skipped: true });
      expect(warnSpy).toHaveBeenCalledTimes(1);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('fails closed in production when secret is missing', async () => {
      const errorSpy = jest
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => undefined);
      const service = new TurnstileService(
        createConfigService({
          'app.nodeEnv': 'production',
          'app.turnstileSecretKey': '',
          'app.storefrontUrl': 'https://peykermoda.com',
        }),
      );

      const result = await service.verify(
        'valid-looking-token',
        '198.51.100.5',
        TURNSTILE_ACTION_CHECKOUT,
      );

      expect(result).toEqual({
        success: false,
        errorCodes: ['missing-secret-key'],
      });
      expect(errorSpy).toHaveBeenCalledTimes(1);
    });

    it('validates hostname against STOREFRONT_URL and expected action when siteverify returns success=true', async () => {
      const fetchMock = jest.fn().mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue({
          success: true,
          hostname: 'peykermoda.com',
          action: TURNSTILE_ACTION_CHECKOUT,
        }),
      });
      global.fetch = fetchMock as unknown as typeof fetch;

      const service = new TurnstileService(
        createConfigService({
          'app.nodeEnv': 'production',
          'app.turnstileSecretKey': 'secret-key-123',
          'app.storefrontUrl': 'https://peykermoda.com',
        }),
      );

      const result = await service.verify(
        '  cf-token-abc  ',
        '::ffff:203.0.113.42',
        TURNSTILE_ACTION_CHECKOUT,
      );

      expect(result).toEqual({ success: true, errorCodes: [] });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe(TURNSTILE_SITEVERIFY_URL);
      expect(init.method).toBe('POST');
      expect(init.headers['Content-Type']).toBe(
        'application/x-www-form-urlencoded',
      );
      const parsedBody = new URLSearchParams(init.body as string);
      expect(parsedBody.get('secret')).toBe('secret-key-123');
      expect(parsedBody.get('response')).toBe('cf-token-abc');
      expect(parsedBody.get('remoteip')).toBe('203.0.113.42');
      expect(init.signal).toBeInstanceOf(AbortSignal);
    });

    it('rejects mismatched or missing hostname and supports TURNSTILE_ALLOWED_HOSTNAMES override', async () => {
      jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

      const defaultHostService = new TurnstileService(
        createConfigService({
          'app.nodeEnv': 'production',
          'app.turnstileSecretKey': 'secret-key-123',
          'app.storefrontUrl': 'https://peykermoda.com',
        }),
      );

      // Mismatched hostname
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue({
          success: true,
          hostname: 'evil.example',
          action: TURNSTILE_ACTION_CHECKOUT,
        }),
      }) as unknown as typeof fetch;
      expect(
        await defaultHostService.verify(
          'tok-1',
          '203.0.113.1',
          TURNSTILE_ACTION_CHECKOUT,
        ),
      ).toEqual({
        success: false,
        errorCodes: ['hostname-mismatch'],
      });

      // Missing hostname
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue({
          success: true,
          action: TURNSTILE_ACTION_CHECKOUT,
        }),
      }) as unknown as typeof fetch;
      expect(
        await defaultHostService.verify(
          'tok-2',
          '203.0.113.1',
          TURNSTILE_ACTION_CHECKOUT,
        ),
      ).toEqual({
        success: false,
        errorCodes: ['hostname-mismatch'],
      });

      // TURNSTILE_ALLOWED_HOSTNAMES override
      const overrideService = new TurnstileService(
        createConfigService({
          'app.nodeEnv': 'production',
          'app.turnstileSecretKey': 'secret-key-123',
          'app.storefrontUrl': 'https://peykermoda.com',
          'app.turnstileAllowedHostnames': [
            'www.peykermoda.com',
            'staging.peykermoda.com',
          ],
        }),
      );

      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue({
          success: true,
          hostname: 'WWW.PEYKERMODA.COM',
          action: TURNSTILE_ACTION_TRACK,
        }),
      }) as unknown as typeof fetch;
      expect(
        await overrideService.verify(
          'tok-3',
          '203.0.113.1',
          TURNSTILE_ACTION_TRACK,
        ),
      ).toEqual({ success: true, errorCodes: [] });

      // Non-overridden STOREFRONT_URL hostname is rejected when override is active
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue({
          success: true,
          hostname: 'peykermoda.com',
          action: TURNSTILE_ACTION_TRACK,
        }),
      }) as unknown as typeof fetch;
      expect(
        await overrideService.verify(
          'tok-4',
          '203.0.113.1',
          TURNSTILE_ACTION_TRACK,
        ),
      ).toEqual({
        success: false,
        errorCodes: ['hostname-mismatch'],
      });
    });

    it('rejects mismatched or missing action when expectedAction is provided', async () => {
      jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

      const service = new TurnstileService(
        createConfigService({
          'app.nodeEnv': 'production',
          'app.turnstileSecretKey': 'secret-key-123',
          'app.storefrontUrl': 'https://peykermoda.com',
        }),
      );

      // Token minted for 'track' replayed on 'checkout'
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue({
          success: true,
          hostname: 'peykermoda.com',
          action: TURNSTILE_ACTION_TRACK,
        }),
      }) as unknown as typeof fetch;
      expect(
        await service.verify(
          'tok-cross-action',
          '203.0.113.1',
          TURNSTILE_ACTION_CHECKOUT,
        ),
      ).toEqual({
        success: false,
        errorCodes: ['action-mismatch'],
      });

      // Missing action
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue({
          success: true,
          hostname: 'peykermoda.com',
        }),
      }) as unknown as typeof fetch;
      expect(
        await service.verify(
          'tok-no-action',
          '203.0.113.1',
          TURNSTILE_ACTION_CHECKOUT,
        ),
      ).toEqual({
        success: false,
        errorCodes: ['action-mismatch'],
      });
    });

    it('resolves CF-Connecting-IP ONLY when TRUST_CLOUDFLARE_IP=true, otherwise uses req.ip', () => {
      const untrustedService = new TurnstileService(
        createConfigService({
          'app.nodeEnv': 'production',
          'app.turnstileSecretKey': 'secret-key-123',
          'app.trustCloudflareIp': false,
        }),
      );

      expect(
        untrustedService.resolveRemoteIp({
          headers: { 'cf-connecting-ip': '198.51.100.77' },
          ip: '203.0.113.10',
        }),
      ).toBe('203.0.113.10');

      const trustedService = new TurnstileService(
        createConfigService({
          'app.nodeEnv': 'production',
          'app.turnstileSecretKey': 'secret-key-123',
          'app.trustCloudflareIp': true,
        }),
      );

      expect(
        trustedService.resolveRemoteIp({
          headers: { 'cf-connecting-ip': ' 198.51.100.77 ' },
          ip: '203.0.113.10',
        }),
      ).toBe('198.51.100.77');

      // Falls back to req.ip when CF-Connecting-IP header is absent
      expect(
        trustedService.resolveRemoteIp({
          headers: {},
          ip: '203.0.113.10',
        }),
      ).toBe('203.0.113.10');
    });

    it('fails closed on missing/oversized token without calling Cloudflare', async () => {
      const fetchMock = jest.fn();
      global.fetch = fetchMock as unknown as typeof fetch;

      const service = new TurnstileService(
        createConfigService({
          'app.nodeEnv': 'production',
          'app.turnstileSecretKey': 'secret-key-123',
          'app.storefrontUrl': 'https://peykermoda.com',
        }),
      );

      expect(await service.verify(undefined)).toEqual({
        success: false,
        errorCodes: ['missing-input-response'],
      });
      expect(await service.verify('   ')).toEqual({
        success: false,
        errorCodes: ['missing-input-response'],
      });
      expect(await service.verify('a'.repeat(2049))).toEqual({
        success: false,
        errorCodes: ['missing-input-response'],
      });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('fails closed on siteverify failure, non-2xx HTTP status, timeout, or network error', async () => {
      jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

      const service = new TurnstileService(
        createConfigService({
          'app.nodeEnv': 'production',
          'app.turnstileSecretKey': 'secret-key-123',
          'app.storefrontUrl': 'https://peykermoda.com',
        }),
      );

      // 1) Cloudflare returns success: false
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue({
          success: false,
          'error-codes': ['invalid-input-response'],
        }),
      }) as unknown as typeof fetch;
      expect(await service.verify('bad-token')).toEqual({
        success: false,
        errorCodes: ['invalid-input-response'],
      });

      // 2) HTTP 500
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 500,
      }) as unknown as typeof fetch;
      expect(await service.verify('token-1')).toEqual({
        success: false,
        errorCodes: ['http-error'],
      });

      // 3) Timeout (AbortError)
      const abortErr = new Error('The operation was aborted');
      abortErr.name = 'AbortError';
      global.fetch = jest
        .fn()
        .mockRejectedValue(abortErr) as unknown as typeof fetch;
      expect(await service.verify('token-2')).toEqual({
        success: false,
        errorCodes: ['timeout'],
      });

      // 4) Network failure
      global.fetch = jest
        .fn()
        .mockRejectedValue(
          new Error('ECONNREFUSED'),
        ) as unknown as typeof fetch;
      expect(await service.verify('token-3')).toEqual({
        success: false,
        errorCodes: ['network-error'],
      });
    });
  });

  describe('TurnstileGuard', () => {
    const createContext = (
      req: Record<string, unknown>,
      metadata?: Record<string, unknown>,
    ): { context: ExecutionContext; reflector: Reflector } => {
      const handler = () => undefined;
      class DummyController {}
      if (metadata) {
        Reflect.defineMetadata(TURNSTILE_OPTIONS_KEY, metadata, handler);
      }

      const context = {
        getHandler: () => handler,
        getClass: () => DummyController,
        switchToHttp: () => ({
          getRequest: () => req,
        }),
      } as unknown as ExecutionContext;

      return { context, reflector: new Reflector() };
    };

    it('skips verification for authenticated customer when skipAuthenticated is true', async () => {
      const turnstileService = {
        verify: jest.fn(),
        resolveRemoteIp: jest.fn(),
      } as unknown as TurnstileService;
      const { context, reflector } = createContext(
        { user: { id: 'cust-1' }, body: {} },
        { skipAuthenticated: true, action: TURNSTILE_ACTION_CHECKOUT },
      );

      const guard = new TurnstileGuard(turnstileService, reflector);
      await expect(guard.canActivate(context)).resolves.toBe(true);
      expect(turnstileService.verify).not.toHaveBeenCalled();
    });

    it('enforces verification for guests and forwards resolved IP and expected action', async () => {
      const turnstileService = {
        verify: jest.fn().mockResolvedValue({ success: true }),
        resolveRemoteIp: jest.fn().mockReturnValue('198.51.100.88'),
      } as unknown as TurnstileService;
      const { context, reflector } = createContext(
        {
          body: { turnstileToken: 'guest-tok' },
          headers: { 'cf-connecting-ip': '198.51.100.88' },
          ip: '203.0.113.5',
        },
        { skipAuthenticated: true, action: TURNSTILE_ACTION_CHECKOUT },
      );

      const guard = new TurnstileGuard(turnstileService, reflector);
      await expect(guard.canActivate(context)).resolves.toBe(true);
      expect(turnstileService.verify).toHaveBeenCalledWith(
        'guest-tok',
        '198.51.100.88',
        TURNSTILE_ACTION_CHECKOUT,
      );
    });

    it('throws ForbiddenException with TURNSTILE_FAILED code when verification fails', async () => {
      const turnstileService = {
        verify: jest.fn().mockResolvedValue({
          success: false,
          errorCodes: ['action-mismatch'],
        }),
        resolveRemoteIp: jest.fn().mockReturnValue('203.0.113.5'),
      } as unknown as TurnstileService;
      const { context, reflector } = createContext(
        {
          body: { turnstileToken: 'bad' },
          ip: '203.0.113.5',
        },
        { action: TURNSTILE_ACTION_TRACK },
      );

      const guard = new TurnstileGuard(turnstileService, reflector);
      try {
        await guard.canActivate(context);
        fail('Expected ForbiddenException');
      } catch (error) {
        expect(error).toBeInstanceOf(ForbiddenException);
        expect((error as ForbiddenException).getResponse()).toEqual({
          code: TURNSTILE_VERIFICATION_FAILED_CODE,
          message: TURNSTILE_VERIFICATION_FAILED_MESSAGE,
        });
      }
    });
  });
});
