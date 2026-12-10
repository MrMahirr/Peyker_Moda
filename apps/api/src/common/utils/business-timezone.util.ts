import { ConfigService } from '@nestjs/config';
import { DEFAULT_BUSINESS_TIMEZONE } from './date-range.util';

export function getBusinessTimezone(configService?: ConfigService): string {
  return (
    configService?.get<string>(
      'app.businessTimezone',
      DEFAULT_BUSINESS_TIMEZONE,
    ) ?? DEFAULT_BUSINESS_TIMEZONE
  );
}
