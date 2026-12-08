import {
  ExecutionContext,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import {
  JSON_CONTENT_TYPE_REQUIRED_MESSAGE,
  JsonContentTypeGuard,
} from './json-content-type.guard';

describe('JsonContentTypeGuard', () => {
  const guard = new JsonContentTypeGuard();

  const makeCtx = (req: {
    method?: string;
    headers?: Record<string, string | string[] | undefined>;
    body?: unknown;
  }) =>
    ({
      switchToHttp: () => ({
        getRequest: () => req,
      }),
    }) as unknown as ExecutionContext;

  it('allows safe HTTP methods without Content-Type', () => {
    expect(guard.canActivate(makeCtx({ method: 'GET', headers: {} }))).toBe(
      true,
    );
    expect(guard.canActivate(makeCtx({ method: 'HEAD', headers: {} }))).toBe(
      true,
    );
    expect(guard.canActivate(makeCtx({ method: 'OPTIONS', headers: {} }))).toBe(
      true,
    );
  });

  it('allows application/json with or without charset parameter on mutating methods', () => {
    expect(
      guard.canActivate(
        makeCtx({
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: { email: 'a@b.com' },
        }),
      ),
    ).toBe(true);

    expect(
      guard.canActivate(
        makeCtx({
          method: 'PUT',
          headers: { 'content-type': 'Application/JSON; charset=utf-8' },
          body: { firstName: 'Ayşe' },
        }),
      ),
    ).toBe(true);
  });

  it.each([
    'application/x-www-form-urlencoded',
    'multipart/form-data; boundary=----WebKitFormBoundary',
    'text/plain',
    'text/plain; charset=utf-8',
    'application/xml',
  ])('rejects non-JSON Content-Type %p with 415', (contentType) => {
    expect(() =>
      guard.canActivate(
        makeCtx({
          method: 'POST',
          headers: { 'content-type': contentType },
        }),
      ),
    ).toThrow(
      new UnsupportedMediaTypeException(JSON_CONTENT_TYPE_REQUIRED_MESSAGE),
    );
  });

  it('rejects mutating requests missing Content-Type when a request body is present', () => {
    expect(() =>
      guard.canActivate(
        makeCtx({
          method: 'POST',
          headers: { 'content-length': '24' },
        }),
      ),
    ).toThrow(UnsupportedMediaTypeException);

    expect(() =>
      guard.canActivate(
        makeCtx({
          method: 'POST',
          headers: { 'transfer-encoding': 'chunked' },
        }),
      ),
    ).toThrow(UnsupportedMediaTypeException);

    expect(() =>
      guard.canActivate(
        makeCtx({
          method: 'DELETE',
          headers: {},
          body: { confirmation: 'HESABIMI SIL' },
        }),
      ),
    ).toThrow(UnsupportedMediaTypeException);
  });

  it('allows truly bodyless mutating requests without Content-Type (e.g. POST refresh/logout)', () => {
    expect(
      guard.canActivate(
        makeCtx({
          method: 'POST',
          headers: {},
        }),
      ),
    ).toBe(true);

    expect(
      guard.canActivate(
        makeCtx({
          method: 'POST',
          headers: { 'content-length': '0' },
          body: {},
        }),
      ),
    ).toBe(true);
  });
});
