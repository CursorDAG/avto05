import {
  PaginationQuery,
  ReportConversationRequest,
  SendChatMessageRequest,
  StartConversationRequest,
} from '@avto05/validators';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';

import { RequireVerifiedEmailGuard } from '../../common/auth/require-verified-email.guard.js';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator.js';
import { zodPipe } from '../../common/pipes/zod-validation.pipe.js';
import { RateLimit } from '../../common/throttle/rate-limit.js';

import { ConversationsService } from './conversations.service.js';

const PaginationPipe = zodPipe(PaginationQuery);
const SendMessagePipe = zodPipe(SendChatMessageRequest);
const StartPipe = zodPipe(StartConversationRequest);
const ReportPipe = zodPipe(ReportConversationRequest);

@Controller('conversations')
export class ConversationsController {
  constructor(private readonly conversations: ConversationsService) {}

  @Get()
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(PaginationPipe) query: { cursor?: string; limit: number },
  ) {
    const page = await this.conversations.listForUser(user.id, query.cursor, query.limit);
    return {
      items: page.items,
      page: { nextCursor: page.nextCursor, limit: query.limit },
    };
  }

  // [contract-change 2026-12-03] Чат стал основным каналом контакта: телефон
  // покупателю больше не нужен, иначе объявление без номера (и без SMS-шлюза)
  // осталось бы недосягаемым. Остаётся подтверждённый email + лимиты чата.
  @Post('start')
  @HttpCode(HttpStatus.OK)
  @UseGuards(RequireVerifiedEmailGuard)
  async start(
    @CurrentUser() user: AuthenticatedUser,
    @Body(StartPipe) body: { listingId: string },
  ) {
    return this.conversations.start(user.id, body.listingId);
  }

  @Get(':id')
  async getOne(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.conversations.getOne(user.id, id);
  }

  @Get(':id/messages')
  async listMessages(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Query(PaginationPipe) query: { cursor?: string; limit: number },
  ) {
    const page = await this.conversations.listMessages(user.id, id, query.cursor, query.limit);
    return {
      items: page.items,
      page: { nextCursor: page.nextCursor, limit: query.limit },
    };
  }

  @Post(':id/messages')
  @HttpCode(HttpStatus.CREATED)
  @RateLimit('conversationMessage')
  async sendMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(SendMessagePipe)
    body: {
      body: string;
      attachmentUrls?: string[];
      clientMessageId?: string;
    },
  ) {
    return this.conversations.sendMessage(user.id, id, body);
  }

  @Post(':id/read')
  @HttpCode(HttpStatus.OK)
  async markRead(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.conversations.markRead(user.id, id);
  }

  @Post(':id/report')
  @HttpCode(HttpStatus.CREATED)
  async report(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(ReportPipe) body: { reason: string; comment?: string; messageId?: string },
  ) {
    return this.conversations.report(user.id, id, body);
  }
}
