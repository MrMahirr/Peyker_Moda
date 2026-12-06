import {
  ArgumentsHost,
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { HttpExceptionFilter } from './http-exception.filter';

const createMockHost = (method = 'POST', url = '/api/auth/login') => {
  const json = jest.fn();
  const status = jest.fn(() => ({ json }));
  const response = { status };
  const request = { method, url };

  const host = {
    switchToHttp: () => ({
      getResponse: () => response,
      getRequest: () => request,
    }),
  } as unknown as ArgumentsHost;

  return { host, status, json };
};

describe('HttpExceptionFilter', () => {
  let filter: HttpExceptionFilter;

  beforeEach(() => {
    filter = new HttpExceptionFilter();
  });

  it('derives "Too Many Requests" for ThrottlerException string responses', () => {
    const { host, status, json } = createMockHost();

    filter.catch(new ThrottlerException(), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.TOO_MANY_REQUESTS);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: 'Too Many Requests',
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        message: ['ThrottlerException: Too Many Requests'],
        path: '/api/auth/login',
      }),
    );
  });

  it('derives the error name from HttpStatus for custom string HttpExceptions', () => {
    const { host, status, json } = createMockHost('GET', '/api/auth/me');

    filter.catch(
      new HttpException('Rate limited', HttpStatus.TOO_MANY_REQUESTS),
      host,
    );

    expect(status).toHaveBeenCalledWith(HttpStatus.TOO_MANY_REQUESTS);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: 'Too Many Requests',
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        message: ['Rate limited'],
      }),
    );
  });

  it('falls back to exception.name when status is not in HttpStatus', () => {
    const { host, status, json } = createMockHost();

    filter.catch(new HttpException('Custom error', 499), host);

    expect(status).toHaveBeenCalledWith(499);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: 'HttpException',
        statusCode: 499,
        message: ['Custom error'],
      }),
    );
  });

  it('preserves explicit error field on object HttpExceptions and derives when omitted', () => {
    const explicit = createMockHost();
    filter.catch(new BadRequestException('Invalid payload'), explicit.host);
    expect(explicit.status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(explicit.json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: 'Bad Request',
        statusCode: HttpStatus.BAD_REQUEST,
        message: ['Invalid payload'],
      }),
    );

    const omitted = createMockHost();
    filter.catch(
      new HttpException({ message: 'Missing field' }, HttpStatus.FORBIDDEN),
      omitted.host,
    );
    expect(omitted.status).toHaveBeenCalledWith(HttpStatus.FORBIDDEN);
    expect(omitted.json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: 'Forbidden',
        statusCode: HttpStatus.FORBIDDEN,
        message: ['Missing field'],
      }),
    );
  });

  it('preserves extra fields (code, currentTotal) on ConflictException object responses', () => {
    const { host, status, json } = createMockHost(
      'POST',
      '/api/store/checkout',
    );

    filter.catch(
      new ConflictException({
        message: 'Sepet tutarı değişti. Lütfen güncel tutarı kontrol edin.',
        code: 'PRICE_CHANGED',
        currentTotal: 259.99,
      }),
      host,
    );

    expect(status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: 'Conflict',
        statusCode: HttpStatus.CONFLICT,
        message: ['Sepet tutarı değişti. Lütfen güncel tutarı kontrol edin.'],
        code: 'PRICE_CHANGED',
        currentTotal: 259.99,
        path: '/api/store/checkout',
      }),
    );
  });
});
