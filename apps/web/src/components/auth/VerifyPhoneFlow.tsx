'use client';

import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Input,
  OtpInput,
  type OtpInputHandle,
} from '@avto05/ui';
import { PhoneStartRequest } from '@avto05/validators';
import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';

import { verificationApi } from '@/lib/api/auth';
import { mapApiErrorToI18n } from '@/lib/error-i18n';

type PhoneFormValues = z.infer<typeof PhoneStartRequest>;

interface SessionState {
  requestId: string;
  phone: string;
  channel: 'WHATSAPP' | 'EMAIL';
  cooldown: number;
}

export function VerifyPhoneFlow() {
  const t = useTranslations('auth.verifyPhone');
  const tc = useTranslations('auth.common');
  const [session, setSession] = useState<SessionState | null>(null);
  const [code, setCode] = useState('');
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const otpRef = useRef<OtpInputHandle>(null);

  useEffect(() => {
    if (session) otpRef.current?.focus();
  }, [session]);

  const phoneForm = useForm<PhoneFormValues>({
    resolver: zodResolver(PhoneStartRequest),
    defaultValues: { phone: '' },
  });

  async function startPhone(values: PhoneFormValues): Promise<void> {
    setServerError(null);
    try {
      const r = await verificationApi.start(values);
      setSession({
        requestId: r.requestId,
        phone: values.phone,
        channel: r.channel as 'WHATSAPP' | 'EMAIL',
        cooldown: r.resendAvailableInSec,
      });
      setCode('');
    } catch (err) {
      setServerError(tc(mapApiErrorToI18n(err)));
    }
  }

  // Код приходит аргументом из onComplete: OtpInput вызывает его сразу после
  // onChange, и state `code` ещё содержит пять цифр — проверка по нему
  // обрывала автоподтверждение после ввода последнего символа.
  async function confirm(value?: string): Promise<void> {
    const candidate = value ?? code;
    if (!session || candidate.length < 6 || submitting) return;
    setServerError(null);
    setSubmitting(true);
    try {
      await verificationApi.confirm({ requestId: session.requestId, code: candidate });
      setDone(true);
    } catch (err) {
      setServerError(tc(mapApiErrorToI18n(err)));
    } finally {
      setSubmitting(false);
    }
  }

  async function resend(useEmail: boolean): Promise<void> {
    if (!session) return;
    setServerError(null);
    try {
      const r = await verificationApi.resend({ requestId: session.requestId, useEmailFallback: useEmail });
      setSession({
        ...session,
        requestId: r.requestId,
        channel: r.channel as 'WHATSAPP' | 'EMAIL',
        cooldown: r.resendAvailableInSec,
      });
      setCode('');
    } catch (err) {
      setServerError(tc(mapApiErrorToI18n(err)));
    }
  }

  if (done) {
    return (
      <Card className="shadow-md">
        <CardHeader>
          <CardTitle>{t('successTitle')}</CardTitle>
          <CardDescription>{t('successBody')}</CardDescription>
        </CardHeader>
        <CardContent>
          <Link href="/me" className="text-brand-red-500 hover:underline">
            {t('toMe')}
          </Link>
        </CardContent>
      </Card>
    );
  }

  if (!session) {
    return (
      <Card className="shadow-md">
        <CardHeader>
          <CardTitle>{t('stepPhoneTitle')}</CardTitle>
          <CardDescription>{t('stepPhoneSubtitle')}</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="flex flex-col gap-4" onSubmit={phoneForm.handleSubmit(startPhone)} noValidate>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-neutral-700">{t('phone')}</span>
              <Input
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="+79280000000"
                invalid={!!phoneForm.formState.errors.phone}
                {...phoneForm.register('phone')}
              />
            </label>
            {serverError ? (
              <p role="alert" className="rounded-sm bg-danger/10 p-2 text-sm text-danger">
                {serverError}
              </p>
            ) : null}
            <Button type="submit" disabled={phoneForm.formState.isSubmitting} fullWidth>
              {phoneForm.formState.isSubmitting ? tc('submitting') : t('submitPhone')}
            </Button>
          </form>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="shadow-md">
      <CardHeader>
        <CardTitle>{t('stepCodeTitle')}</CardTitle>
        <CardDescription>
          {session.channel === 'EMAIL'
            ? t('stepCodeSubtitleEmail')
            : t('stepCodeSubtitleWa', { phone: session.phone })}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <OtpInput
          ref={otpRef}
          value={code}
          onChange={setCode}
          onComplete={(value) => void confirm(value)}
          invalid={!!serverError}
        />
        {serverError ? (
          <p role="alert" className="text-center text-sm text-danger">
            {serverError}
          </p>
        ) : null}
        <Button onClick={() => void confirm()} disabled={code.length < 6 || submitting} fullWidth>
          {submitting ? tc('submitting') : t('submitCode')}
        </Button>
      </CardContent>
      <CardFooter className="flex justify-between text-sm">
        <ResendButton initial={session.cooldown} onResend={() => resend(false)} t={t} />
        {session.channel !== 'EMAIL' ? (
          <button
            type="button"
            onClick={() => resend(true)}
            className="text-brand-red-500 hover:underline"
          >
            {t('useEmailFallback')}
          </button>
        ) : null}
      </CardFooter>
    </Card>
  );
}

interface ResendProps {
  initial: number;
  onResend: () => void;
  t: ReturnType<typeof useTranslations<'auth.verifyPhone'>>;
}

function ResendButton({ initial, onResend, t }: ResendProps) {
  const [sec, setSec] = useState(initial);
  useEffect(() => setSec(initial), [initial]);
  useEffect(() => {
    if (sec <= 0) return;
    const id = setTimeout(() => setSec((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [sec]);

  if (sec > 0) {
    return <span className="text-neutral-500">{t('resendIn', { sec })}</span>;
  }
  return (
    <button type="button" onClick={onResend} className="text-brand-red-500 hover:underline">
      {t('resend')}
    </button>
  );
}
