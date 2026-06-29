import { Global, Module } from '@nestjs/common';

import { loadEnv, type AppEnv } from './env.js';

export const ENV = Symbol.for('avto05.env');

@Global()
@Module({
  providers: [
    {
      provide: ENV,
      useFactory: (): AppEnv => loadEnv(),
    },
  ],
  exports: [ENV],
})
export class ConfigModule {}
