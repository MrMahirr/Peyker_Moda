export const CORS_EXPOSED_HEADERS = [
  'Content-Disposition',
  'Retry-After',
  'Retry-After-refresh-token',
  'Retry-After-auth',
  'Retry-After-default',
  'X-RateLimit-Limit',
  'X-RateLimit-Remaining',
  'X-RateLimit-Reset',
  'X-RateLimit-Limit-refresh-token',
  'X-RateLimit-Remaining-refresh-token',
  'X-RateLimit-Reset-refresh-token',
  'X-RateLimit-Limit-auth',
  'X-RateLimit-Remaining-auth',
  'X-RateLimit-Reset-auth',
];

export function buildCorsOptions(corsOrigin: string) {
  return {
    origin: corsOrigin.split(',').map((o) => o.trim()),
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
    allowedHeaders:
      'Content-Type,Accept,Authorization,X-Requested-With,Idempotency-Key,X-PM-Auth,X-Payment-Session',
    exposedHeaders: CORS_EXPOSED_HEADERS,
  };
}
