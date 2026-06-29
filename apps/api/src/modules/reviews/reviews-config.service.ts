import { Inject, Injectable } from '@nestjs/common';

import { ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';
import { AdminConfigService } from '../admin/config/admin-config.service.js';

// [phase-2.5 #1] Источник правды флага премодерации отзывов: AdminConfig
// (`moderation.reviewsRequireApproval`). ENV `REVIEWS_REQUIRE_APPROVAL` —
// initial-default, используется как fallback пока запись не сидирована
// или если AdminConfigService недоступен.
@Injectable()
export class ReviewsConfigService {
  constructor(
    @Inject(ENV) private readonly env: AppEnv,
    private readonly adminConfig: AdminConfigService,
  ) {}

  async requireApproval(): Promise<boolean> {
    return this.adminConfig.get<boolean>(
      'moderation.reviewsRequireApproval',
      this.env.REVIEWS_REQUIRE_APPROVAL,
    );
  }
}
