import { Injectable, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

const INCREMENT_WITH_EXPIRE_LUA = `
local current = redis.call('INCR', KEYS[1])
if current == 1 or redis.call('TTL', KEYS[1]) == -1 then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1]))
end
return current
`;

const COMPARE_AND_DELETE_LUA = `
local current = redis.call('GET', KEYS[1])
if not current or current ~= ARGV[1] then
  return 0
end
redis.call('DEL', KEYS[1])
if KEYS[2] and KEYS[2] ~= '' then
  redis.call('DEL', KEYS[2])
end
return 1
`;

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly client: Redis;
  private readonly logger = new Logger(RedisService.name);

  constructor(private configService: ConfigService) {
    const host = this.configService.get<string>('app.redisHost', 'localhost');
    const port = this.configService.get<number>('app.redisPort', 6379);
    const password = this.configService.get<string>('app.redisPassword', '');

    this.client = new Redis({
      host,
      port,
      password: password || undefined,
      maxRetriesPerRequest: 3,
      retryStrategy: (times) => {
        if (times > 3) {
          this.logger.error(
            'Redis bağlantısı kurulamıyor, yeniden deneme durduruluyor.',
          );
          return null;
        }
        return Math.min(times * 200, 2000);
      },
    });

    this.client.on('connect', () => {
      this.logger.log('Redis bağlantısı kuruldu');
    });

    this.client.on('error', (err) => {
      this.logger.error(`Redis hatası: ${err.message}`);
    });
  }

  getClient(): Redis {
    return this.client;
  }

  isAvailable(): boolean {
    const status = this.client?.status;
    return status === 'ready' || status === 'connect';
  }

  async setIfNotExists(
    key: string,
    value: string,
    ttlSeconds: number,
  ): Promise<boolean> {
    const result = await this.client.set(key, value, 'EX', ttlSeconds, 'NX');
    return result === 'OK';
  }

  async get(key: string): Promise<string | null> {
    return this.client.get(key);
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (ttlSeconds) {
      await this.client.setex(key, ttlSeconds, value);
    } else {
      await this.client.set(key, value);
    }
  }

  async del(key: string): Promise<void> {
    await this.client.del(key);
  }

  async getJson<T>(key: string): Promise<T | null> {
    const data = await this.client.get(key);
    if (!data) return null;
    try {
      return JSON.parse(data) as T;
    } catch {
      return null;
    }
  }

  async setJson<T>(key: string, value: T, ttlSeconds?: number): Promise<void> {
    await this.set(key, JSON.stringify(value), ttlSeconds);
  }

  async increment(key: string): Promise<number> {
    return this.client.incr(key);
  }

  /**
   * Anahtarı atomik olarak artırır; ilk artışta (veya TTL yoksa) süreyi aynı Lua adımında atar.
   */
  async incrementWithExpire(key: string, ttlSeconds: number): Promise<number> {
    const result = await this.client.eval(
      INCREMENT_WITH_EXPIRE_LUA,
      1,
      key,
      String(ttlSeconds),
    );
    return Number(result);
  }

  /**
   * Anahtarın değeri beklenen değerle eşleşiyorsa atomik olarak siler (isteğe bağlı ikinci anahtarla birlikte).
   * Eşzamanlı tek kullanımlık tüketim (compare-and-delete) için kullanılır.
   */
  async compareAndDelete(
    key: string,
    expectedValue: string,
    extraDeleteKey?: string,
  ): Promise<boolean> {
    const result = extraDeleteKey
      ? await this.client.eval(
          COMPARE_AND_DELETE_LUA,
          2,
          key,
          extraDeleteKey,
          expectedValue,
        )
      : await this.client.eval(COMPARE_AND_DELETE_LUA, 1, key, expectedValue);
    return Number(result) === 1;
  }

  async expire(key: string, ttlSeconds: number): Promise<void> {
    await this.client.expire(key, ttlSeconds);
  }

  async exists(key: string): Promise<boolean> {
    const result = await this.client.exists(key);
    return result === 1;
  }

  async flushPattern(pattern: string): Promise<void> {
    const keys = await this.client.keys(pattern);
    if (keys.length > 0) {
      await this.client.del(...keys);
    }
  }

  async onModuleDestroy() {
    await this.client.quit();
    this.logger.log('Redis bağlantısı kapatıldı');
  }
}
