import { Injectable } from '@nestjs/common';

// TODO: подключить когда будет ФИО владельца из O1 (пока нет).
// ФССП ищет по ФИО + дате рождения, а не по VIN. Модуль-заглушка для API-контракта.
@Injectable()
export class FsspClient {
  async search(): Promise<{ status: 'pending'; executions: [] }> {
    return { status: 'pending', executions: [] };
  }
}
