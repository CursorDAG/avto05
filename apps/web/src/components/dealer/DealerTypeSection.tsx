'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@avto05/ui';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { dealerApi, type DealerProfilePrivate } from '@/lib/api/dealer';

const SELF_TYPES = ['DEALERSHIP', 'DISMANTLING', 'PARTS_SHOP'] as const;
type SelfType = (typeof SELF_TYPES)[number];

export function DealerTypeSection() {
  const t = useTranslations('dealer.settings');
  const tType = useTranslations('dealer.type');
  const [profile, setProfile] = useState<DealerProfilePrivate | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasProfile, setHasProfile] = useState<boolean | null>(null);

  useEffect(() => {
    dealerApi
      .getMine()
      .then((p) => {
        setProfile(p);
        setHasProfile(true);
      })
      .catch((err: unknown) => {
        // 404 — пользователь не дилер; не показываем секцию.
        const status =
          typeof err === 'object' && err && 'status' in err
            ? (err as { status?: number }).status
            : undefined;
        if (status === 404) setHasProfile(false);
        else {
          setHasProfile(false);
          setLoadFailed(true);
        }
      });
  }, []);

  if (hasProfile !== true) {
    if (loadFailed) {
      return (
        <Card>
          <CardHeader>
            <CardTitle>{t('sectionTitle')}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-danger">{t('loadFailed')}</p>
          </CardContent>
        </Card>
      );
    }
    return null;
  }

  async function onChange(type: SelfType): Promise<void> {
    setPending(true);
    setSaved(false);
    setError(null);
    try {
      const res = await dealerApi.patchMine({ type });
      setProfile((prev) => (prev ? { ...prev, type: res.type } : prev));
      setSaved(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPending(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('sectionTitle')}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="mb-4 text-sm text-neutral-600">{t('sectionDescription')}</p>
        <fieldset
          className="flex flex-col gap-2"
          aria-label={t('typeLabel')}
          disabled={pending}
        >
          {SELF_TYPES.map((opt) => (
            <label
              key={opt}
              className="flex cursor-pointer items-center gap-3 rounded-md border border-neutral-200 p-3 hover:border-brand-red-300"
            >
              <input
                type="radio"
                name="dealer-type"
                value={opt}
                checked={profile?.type === opt}
                onChange={() => onChange(opt)}
                className="h-4 w-4"
                data-testid={`dealer-type-${opt}`}
              />
              <span className="text-sm text-neutral-800">{tType(opt)}</span>
            </label>
          ))}
        </fieldset>
        {pending ? <p className="mt-3 text-sm text-neutral-500">{t('submitting')}</p> : null}
        {saved ? <p className="mt-3 text-sm text-success">{t('saved')}</p> : null}
        {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
      </CardContent>
    </Card>
  );
}
