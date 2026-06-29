// Публичный экспорт VerificationModule — то, что после мерджа фазы 1
// будут импортировать другие треки (в первую очередь C на /listings/:id/submit).
export { VerificationModule } from './verification.module.js';
export { VerificationService } from './verification.service.js';
export { RequireVerifiedPhoneGuard } from '../../common/auth/require-verified-phone.guard.js';
export { GreenApiService } from './green-api.service.js';
