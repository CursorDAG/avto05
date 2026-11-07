import { Module } from '@nestjs/common';

import { AuthModule } from '../../auth/auth.module.js';

import { AdminUsersController } from './admin-users.controller.js';
import { AdminUsersService } from './admin-users.service.js';

@Module({
  // AuthModule даёт MfaService (проверка второго фактора при смене роли).
  imports: [AuthModule],
  controllers: [AdminUsersController],
  providers: [AdminUsersService],
})
export class AdminUsersModule {}
