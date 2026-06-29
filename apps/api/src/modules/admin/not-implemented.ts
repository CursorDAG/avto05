import { HttpException, HttpStatus } from '@nestjs/common';

// Все B4-эндпоинты (admin CRUD каталога/гео) реализуются в треке E (фаза 1).
// До этого момента возвращаем 501 Not Implemented с RFC 7807 problem+JSON.
export function notImplemented(): never {
  throw new HttpException(
    {
      type: 'urn:avto05:not-implemented',
      title: 'Not Implemented',
      status: 501,
      detail: 'Admin catalog/geo CRUD будет реализован в треке E (фаза 1).',
    },
    HttpStatus.NOT_IMPLEMENTED,
  );
}
