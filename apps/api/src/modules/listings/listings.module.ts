import { Module } from '@nestjs/common';

import { RequireVerifiedEmailGuard } from '../../common/auth/require-verified-email.guard.js';
import { AuthModule } from '../auth/auth.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { VerificationModule } from '../verification/verification.module.js';

import { ListingHistoryService } from './history.service.js';
import { InlineWorkerHost } from './inline-worker.host.js';
import {
  ListingsController,
  MyListingsController,
  UserListingsController,
} from './listings.controller.js';
import { ListingsService } from './listings.service.js';
import { MeiliSearchService } from './meili-search.service.js';
import { ListingPhotosController } from './photos.controller.js';
import { ListingPhotosService } from './photos.service.js';
import { SearchIndexEventsService } from './search-index-events.service.js';
import { ListingSimilarService } from './similar.service.js';
import { SmartSearchService } from './smart-search.service.js';

@Module({
  imports: [PrismaModule, AuthModule, StorageModule, VerificationModule],
  controllers: [
    ListingsController,
    MyListingsController,
    UserListingsController,
    ListingPhotosController,
  ],
  providers: [
    ListingsService,
    ListingHistoryService,
    ListingPhotosService,
    ListingSimilarService,
    InlineWorkerHost,
    SearchIndexEventsService,
    MeiliSearchService,
    SmartSearchService,
    RequireVerifiedEmailGuard,
  ],
  exports: [ListingsService, ListingHistoryService, SearchIndexEventsService],
})
export class ListingsModule {}
