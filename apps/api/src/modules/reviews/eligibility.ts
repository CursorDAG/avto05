import type { ReviewType, ReviewStatus } from '@avto05/db';

export class ReviewEligibilityError extends Error {
  constructor(
    public readonly code:
      | 'self_review_forbidden'
      | 'conversation_not_found'
      | 'conversation_not_a_participant'
      | 'conversation_target_mismatch'
      | 'conversation_required_for_buyer_review'
      | 'duplicate_review'
      | 'target_user_not_found',
    message: string,
  ) {
    super(message);
    this.name = 'ReviewEligibilityError';
  }
}

export interface ConversationFacts {
  id: string;
  buyerId: string;
  sellerId: string;
}

// Чистая логика eligibility — без БД, тестируется без моков.
export function determineReviewType(
  authorId: string,
  targetUserId: string,
  conversation: ConversationFacts,
): ReviewType {
  if (authorId === conversation.buyerId && targetUserId === conversation.sellerId) {
    return 'BUYER_TO_SELLER';
  }
  if (authorId === conversation.sellerId && targetUserId === conversation.buyerId) {
    return 'SELLER_TO_BUYER';
  }
  throw new ReviewEligibilityError(
    'conversation_target_mismatch',
    'Автор и получатель отзыва должны быть участниками диалога.',
  );
}

export function assertNotSelfReview(authorId: string, targetUserId: string): void {
  if (authorId === targetUserId) {
    throw new ReviewEligibilityError(
      'self_review_forbidden',
      'Нельзя оставить отзыв самому себе.',
    );
  }
}

export function nextStatusOnCreate(requireApproval: boolean): ReviewStatus {
  return requireApproval ? 'PENDING' : 'APPROVED';
}
