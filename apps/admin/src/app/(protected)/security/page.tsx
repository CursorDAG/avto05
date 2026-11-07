import { MfaSecurityView, type MfaStatus } from './_components/MfaSecurityView';

import { apiFetch } from '@/lib/api-client';
import { requireSession } from '@/lib/session';

export const metadata = { title: 'Безопасность — Avto05.ru' };

export default async function SecurityPage() {
  const session = await requireSession();
  const res = await apiFetch('/me/mfa');
  const status: MfaStatus = res.ok
    ? ((await res.json()) as MfaStatus)
    : { enabled: false, enabledAt: null, recoveryCodesLeft: 0 };

  return (
    <div className="flex flex-col gap-4">
      <header>
        <h2 className="text-2xl font-bold text-neutral-900">Безопасность</h2>
        <p className="mt-1 text-sm text-neutral-500">
          Второй фактор защищает чувствительные операции: смену ролей и другие
          административные действия.
        </p>
      </header>
      <MfaSecurityView initialStatus={status} email={session.email} role={session.role} />
    </div>
  );
}
