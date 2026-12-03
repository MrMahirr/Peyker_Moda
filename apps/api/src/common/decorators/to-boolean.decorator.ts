import { Transform } from 'class-transformer';

/**
 * Safely transforms query-string booleans when NestJS ValidationPipe runs with
 * `enableImplicitConversion: true`. Because implicit conversion coerces any
 * non-empty string (including `"false"`) into `true` before `@Transform` reads
 * `value`, we inspect the raw input on `obj[key]`.
 */
export function ToBoolean(): PropertyDecorator {
  return Transform(({ obj, key }) => {
    const raw = (obj as Record<string, unknown> | undefined)?.[key];
    if (raw === 'true' || raw === true) {
      return true;
    }
    if (raw === 'false' || raw === false) {
      return false;
    }
    return undefined;
  });
}
