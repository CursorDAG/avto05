import type { ListingStatus } from '@avto05/db';

export type ListingTransition =
  | 'CREATE'
  | 'UPDATE'
  | 'PRICE_CHANGED'
  | 'SUBMIT'
  | 'AUTO_APPROVE'
  | 'AUTO_REJECT'
  | 'NEEDS_HUMAN'
  | 'PUBLISH'
  | 'REJECT'
  | 'REQUEST_EDIT'
  | 'ARCHIVE'
  | 'UNARCHIVE'
  | 'MARK_SOLD'
  | 'EXPIRE'
  | 'REPORT'
  | 'SOFT_DELETE';

const ALLOWED: Record<ListingStatus, ListingStatus[]> = {
  DRAFT: ['SUBMITTED', 'ARCHIVED'],
  SUBMITTED: ['AUTO_APPROVED', 'NEEDS_HUMAN', 'PUBLISHED', 'REJECTED', 'NEEDS_EDIT'],
  AUTO_APPROVED: ['PUBLISHED', 'NEEDS_HUMAN'],
  NEEDS_HUMAN: ['PUBLISHED', 'REJECTED', 'NEEDS_EDIT'],
  PUBLISHED: ['ARCHIVED', 'SOLD', 'EXPIRED', 'REPORTED', 'NEEDS_EDIT'],
  REPORTED: ['PUBLISHED', 'REJECTED', 'NEEDS_EDIT', 'ARCHIVED'],
  REJECTED: ['DRAFT', 'ARCHIVED'],
  NEEDS_EDIT: ['DRAFT', 'SUBMITTED', 'ARCHIVED'],
  EXPIRED: ['SUBMITTED', 'ARCHIVED'],
  SOLD: ['ARCHIVED'],
  ARCHIVED: ['SUBMITTED'],
};

export function canTransition(
  from: ListingStatus,
  to: ListingStatus,
): boolean {
  if (from === to) return false;
  return ALLOWED[from]?.includes(to) ?? false;
}

export function assertTransition(
  from: ListingStatus,
  to: ListingStatus,
): void {
  if (!canTransition(from, to)) {
    throw new Error(`Illegal listing transition: ${from} -> ${to}`);
  }
}

export const PUBLIC_VISIBLE_STATUSES: ListingStatus[] = ['PUBLISHED'];
export const OWNER_HIDDEN_STATUSES: ListingStatus[] = [];
