import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DEFAULT_STOREFRONT_URL } from '../../config/env.validation';
import {
  TURNSTILE_SITEVERIFY_URL,
  TURNSTILE_TIMEOUT_MS,
  TURNSTILE_TOKEN_MAX_LENGTH,
} from './turnstile.constants';

export interface TurnstileVerificationResult {
  success: boolean;
  skipped?: boolean;
  errorCodes?: string[];
}

export interface TurnstileRequestLike {
  headers?: Record<string, string | string[] | undefined>;
  ip?: string;
  socket?: { remoteAddress?: string };
}

interface CloudflareSiteverifyResponse {
  success?: unknown;
  hostname?: unknown;
  action?: unknown;
  'error-codes'?: unknown;
}

function normalizeHostnameEntry(entry: string): string | null {
  const trimmed = entry.trim().toLowerCase();
  if (!trimmed) {
    return null;
  }

  try {
    if (trimmed.includes('://')) {
      return new URL(trimmed).hostname.toLowerCase() || null;
    }
    return new URL(`https://${trimmed}`).hostname.toLowerCase() || null;
  } catch {
    return null;
  }
}

@Injectable()
export class TurnstileService {
  private readonly logger = new Logger(TurnstileService.name);
  private readonly secretKey: string;
  private readonly isProduction: boolean;
  private readonly allowedHostnames: ReadonlySet<string>;
  private readonly trustCloudflareIp: boolean;

  constructor(private readonly configService: ConfigService) {
    const configuredSecret =
      this.configService.get<string>('app.turnstileSecretKey') ??
      this.configService.get<string>('TURNSTILE_SECRET_KEY') ??
      '';
    this.secretKey = configuredSecret.trim();

    const nodeEnv =
      this.configService.get<string>('app.nodeEnv') ??
      this.configService.get<string>('NODE_ENV') ??
      process.env.NODE_ENV ??
      'development';
    this.isProduction = nodeEnv === 'production';

    this.allowedHostnames = this.resolveAllowedHostnames();
    this.trustCloudflareIp = this.resolveTrustCloudflareIp();

    if (!this.secretKey && !this.isProduction) {
      this.logger.warn(
        'TURNSTILE_SECRET_KEY yapılandırılmamış; production dışı ortamda Turnstile doğrulaması atlanacak.',
      );
    }
  }

  private resolveAllowedHostnames(): ReadonlySet<string> {
    const configuredOverride =
      this.configService.get<string[] | string>(
        'app.turnstileAllowedHostnames',
      ) ?? this.configService.get<string>('TURNSTILE_ALLOWED_HOSTNAMES');

    const rawEntries = Array.isArray(configuredOverride)
      ? configuredOverride
      : typeof configuredOverride === 'string'
        ? configuredOverride.split(',')
        : [];

    const normalizedOverride = rawEntries
      .map((entry) =>
        typeof entry === 'string' ? normalizeHostnameEntry(entry) : null,
      )
      .filter((hostname): hostname is string => Boolean(hostname));

    if (normalizedOverride.length > 0) {
      return new Set(normalizedOverride);
    }

    const storefrontUrl =
      this.configService.get<string>('app.storefrontUrl') ??
      this.configService.get<string>('STOREFRONT_URL') ??
      process.env.STOREFRONT_URL ??
      DEFAULT_STOREFRONT_URL;

    const storefrontHostname = normalizeHostnameEntry(storefrontUrl);
    return storefrontHostname ? new Set([storefrontHostname]) : new Set();
  }

  private resolveTrustCloudflareIp(): boolean {
    const configured =
      this.configService.get<boolean | string>('app.trustCloudflareIp') ??
      this.configService.get<boolean | string>('TRUST_CLOUDFLARE_IP');

    if (typeof configured === 'boolean') {
      return configured;
    }
    if (typeof configured === 'string') {
      return configured.trim().toLowerCase() === 'true';
    }
    return false;
  }

  isConfigured(): boolean {
    return this.secretKey.length > 0;
  }

  resolveRemoteIp(req?: TurnstileRequestLike): string | undefined {
    if (this.trustCloudflareIp && req?.headers) {
      const rawCfIp =
        req.headers['cf-connecting-ip'] ?? req.headers['CF-Connecting-IP'];
      if (typeof rawCfIp === 'string' && rawCfIp.trim().length > 0) {
        return rawCfIp.trim();
      }
    }
    return req?.ip || req?.socket?.remoteAddress;
  }

  async verify(
    token: string | undefined | null,
    remoteIp?: string | null,
    expectedAction?: string,
  ): Promise<TurnstileVerificationResult> {
    if (!this.secretKey) {
      if (this.isProduction) {
        this.logger.error(
          'Production ortamında TURNSTILE_SECRET_KEY eksik; doğrulama reddedildi.',
        );
        return { success: false, errorCodes: ['missing-secret-key'] };
      }
      return { success: true, skipped: true };
    }

    const trimmedToken = typeof token === 'string' ? token.trim() : '';
    if (!trimmedToken || trimmedToken.length > TURNSTILE_TOKEN_MAX_LENGTH) {
      return { success: false, errorCodes: ['missing-input-response'] };
    }

    const form = new URLSearchParams();
    form.set('secret', this.secretKey);
    form.set('response', trimmedToken);

    const normalizedIp =
      typeof remoteIp === 'string'
        ? remoteIp.trim().replace(/^::ffff:/i, '')
        : '';
    if (normalizedIp) {
      form.set('remoteip', normalizedIp);
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      controller.abort();
    }, TURNSTILE_TIMEOUT_MS);

    try {
      const response = await fetch(TURNSTILE_SITEVERIFY_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
        signal: controller.signal,
      });

      if (!response.ok) {
        this.logger.warn(
          `Turnstile siteverify HTTP hatası: ${response.status}`,
        );
        return { success: false, errorCodes: ['http-error'] };
      }

      const data = (await response.json()) as CloudflareSiteverifyResponse;
      const errorCodes = Array.isArray(data?.['error-codes'])
        ? data['error-codes'].filter(
            (code): code is string => typeof code === 'string',
          )
        : [];

      if (data?.success !== true) {
        this.logger.warn(
          `Turnstile doğrulaması başarısız oldu: ${errorCodes.join(', ') || 'unknown'}`,
        );
        return {
          success: false,
          errorCodes:
            errorCodes.length > 0 ? errorCodes : ['verification-failed'],
        };
      }

      const responseHostname =
        typeof data.hostname === 'string'
          ? normalizeHostnameEntry(data.hostname)
          : null;
      if (
        this.allowedHostnames.size === 0 ||
        !responseHostname ||
        !this.allowedHostnames.has(responseHostname)
      ) {
        this.logger.warn(
          `Turnstile hostname doğrulaması başarısız oldu (gelen=${typeof data.hostname === 'string' ? data.hostname : 'empty'})`,
        );
        return { success: false, errorCodes: ['hostname-mismatch'] };
      }

      const normalizedExpectedAction =
        typeof expectedAction === 'string' ? expectedAction.trim() : '';
      if (normalizedExpectedAction) {
        const responseAction =
          typeof data.action === 'string' ? data.action.trim() : '';
        if (!responseAction || responseAction !== normalizedExpectedAction) {
          this.logger.warn(
            `Turnstile action doğrulaması başarısız oldu (beklenen=${normalizedExpectedAction}, gelen=${responseAction || 'empty'})`,
          );
          return { success: false, errorCodes: ['action-mismatch'] };
        }
      }

      return { success: true, errorCodes };
    } catch (error: unknown) {
      const isAbort =
        error instanceof Error &&
        (error.name === 'AbortError' || error.name === 'TimeoutError');
      this.logger.warn(
        `Turnstile doğrulama isteği başarısız (${isAbort ? 'timeout' : 'network'}): ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return {
        success: false,
        errorCodes: [isAbort ? 'timeout' : 'network-error'],
      };
    } finally {
      clearTimeout(timeoutId);
    }
  }
}
