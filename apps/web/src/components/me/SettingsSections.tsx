'use client';

import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  PasswordInput,
} from '@avto05/ui';
import { ChangeEmailRequest, PasswordChangeRequest, UpdateMeRequest } from '@avto05/validators';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { DealerTypeSection } from '@/components/dealer/DealerTypeSection';
import { authApi, meApi } from '@/lib/api/auth';
// [track-W14] dealer-type — секция «Тип дилера», рендерится только если у
// пользователя есть DealerProfile (компонент сам решает по 404 от /me/dealer-profile).
import { mapApiErrorToI18n } from '@/lib/error-i18n';

const PasswordSchema = PasswordChangeRequest.extend({
  confirmPassword: z.string().min(8),
}).refine((d) => d.newPassword === d.confirmPassword, {
  path: ['confirmPassword'],
  message: 'mismatch',
});

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 2 * 1024 * 1024;

export function SettingsSections() {
  const tc = useTranslations('auth.common');
  return (
    <div className="container-content flex flex-col gap-6 py-10">
      <ProfileSection mapErr={mapApiErrorToI18n} tc={tc} />
      <DealerTypeSection />
      <PasswordSection mapErr={mapApiErrorToI18n} tc={tc} />
      <EmailSection mapErr={mapApiErrorToI18n} tc={tc} />
      <AvatarSection />
    </div>
  );
}

interface SectionDeps {
  mapErr: (e: unknown) => string;
  tc: ReturnType<typeof useTranslations<'auth.common'>>;
}

function ProfileSection({ mapErr, tc }: SectionDeps) {
  const t = useTranslations('settings.profile');
  type V = z.infer<typeof UpdateMeRequest>;
  const [saved, setSaved] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const { register, handleSubmit, reset, formState } = useForm<V>({
    resolver: zodResolver(UpdateMeRequest),
    defaultValues: { name: '', region: '', city: '' },
  });

  useEffect(() => {
    meApi.get().then((u) => reset({ name: u.name, region: u.region ?? '', city: u.city ?? '' })).catch(() => undefined);
  }, [reset]);

  async function onSubmit(values: V): Promise<void> {
    setSaved(false);
    setServerError(null);
    try {
      await meApi.patch(values);
      setSaved(true);
    } catch (err) {
      setServerError(tc(mapErr(err)));
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('title')}</CardTitle>
      </CardHeader>
      <CardContent>
        <form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
          <label className="flex flex-col gap-1 text-sm">
            <span>{t('name')}</span>
            <Input {...register('name')} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span>{t('region')}</span>
            <Input {...register('region')} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span>{t('city')}</span>
            <Input {...register('city')} />
          </label>
          {serverError ? <p className="text-sm text-danger">{serverError}</p> : null}
          {saved ? <p className="text-sm text-success">{t('saved')}</p> : null}
          <Button type="submit" disabled={formState.isSubmitting} className="self-start">
            {formState.isSubmitting ? tc('submitting') : t('submit')}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function PasswordSection({ mapErr, tc }: SectionDeps) {
  const t = useTranslations('settings.password');
  type V = z.infer<typeof PasswordSchema>;
  const [saved, setSaved] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<V>({
    resolver: zodResolver(PasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  async function onSubmit(values: V): Promise<void> {
    setSaved(false);
    setServerError(null);
    try {
      await authApi.changePassword({ currentPassword: values.currentPassword, newPassword: values.newPassword });
      setSaved(true);
      reset();
    } catch (err) {
      setServerError(tc(mapErr(err)));
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('title')}</CardTitle>
      </CardHeader>
      <CardContent>
        <form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
          <div className="flex flex-col gap-1 text-sm">
            <label htmlFor="settings-current-password">{t('current')}</label>
            <PasswordInput
              id="settings-current-password"
              autoComplete="current-password"
              {...register('currentPassword')}
            />
          </div>
          <div className="flex flex-col gap-1 text-sm">
            <label htmlFor="settings-new-password">{t('new')}</label>
            <PasswordInput
              id="settings-new-password"
              autoComplete="new-password"
              {...register('newPassword')}
            />
          </div>
          <div className="flex flex-col gap-1 text-sm">
            <label htmlFor="settings-confirm-password">{t('confirm')}</label>
            <PasswordInput
              id="settings-confirm-password"
              autoComplete="new-password"
              {...register('confirmPassword')}
            />
            {errors.confirmPassword?.message === 'mismatch' ? (
              <span className="text-xs text-danger">пароли не совпадают</span>
            ) : null}
          </div>
          {serverError ? <p className="text-sm text-danger">{serverError}</p> : null}
          {saved ? <p className="text-sm text-success">{t('saved')}</p> : null}
          <Button type="submit" disabled={isSubmitting} className="self-start">
            {isSubmitting ? tc('submitting') : t('submit')}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function EmailSection({ mapErr, tc }: SectionDeps) {
  const t = useTranslations('settings.email');
  type V = z.infer<typeof ChangeEmailRequest>;
  const [serverError, setServerError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<V>({
    resolver: zodResolver(ChangeEmailRequest),
    defaultValues: { newEmail: '', currentPassword: '' },
  });

  async function onSubmit(values: V): Promise<void> {
    setServerError(null);
    try {
      await meApi.emailChange(values);
      setDone(true);
      reset();
    } catch (err) {
      setServerError(tc(mapErr(err)));
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('title')}</CardTitle>
      </CardHeader>
      <CardContent>
        {done ? (
          <p className="text-sm text-success">{t('checkInbox')}</p>
        ) : (
          <form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
            <label className="flex flex-col gap-1 text-sm">
              <span>{t('newEmail')}</span>
              <Input type="email" autoComplete="email" {...register('newEmail')} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span>{t('currentPassword')}</span>
              <PasswordInput autoComplete="current-password" {...register('currentPassword')} />
            </label>
            {serverError ? <p className="text-sm text-danger">{serverError}</p> : null}
            <Button type="submit" disabled={isSubmitting} className="self-start">
              {isSubmitting ? tc('submitting') : t('submit')}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

function AvatarSection() {
  const t = useTranslations('settings.avatar');
  const fileRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<'idle' | 'uploading' | 'saving' | 'done'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  useEffect(() => {
    meApi.get().then((u) => setAvatarUrl(u.avatarUrl)).catch(() => undefined);
  }, []);

  async function onChange(e: React.ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (!ALLOWED_TYPES.includes(file.type)) {
      setError(t('errorBadType'));
      return;
    }
    if (file.size > MAX_BYTES) {
      setError(t('errorTooLarge'));
      return;
    }
    setStatus('uploading');
    try {
      const presigned = await meApi.avatarUploadUrl(file);
      const putRes = await fetch(presigned.uploadUrl, {
        method: 'PUT',
        headers: { 'content-type': file.type, 'content-length': String(file.size) },
        body: file,
      });
      if (!putRes.ok) {
        setError(`upload failed (${putRes.status})`);
        setStatus('idle');
        return;
      }
      setStatus('saving');
      const r = await meApi.avatarConfirm({ fileKey: presigned.fileKey });
      setAvatarUrl(r.avatarUrl);
      setStatus('done');
    } catch (err) {
      setError((err as Error).message);
      setStatus('idle');
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('title')}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatarUrl} alt="" className="h-20 w-20 rounded-full object-cover" />
        ) : null}
        <input
          ref={fileRef}
          type="file"
          accept={ALLOWED_TYPES.join(',')}
          onChange={onChange}
          className="block text-sm"
        />
        <p className="text-xs text-neutral-500">{t('constraints')}</p>
        {status === 'uploading' ? <p className="text-sm">{t('uploading')}</p> : null}
        {status === 'saving' ? <p className="text-sm">{t('saving')}</p> : null}
        {status === 'done' ? <p className="text-sm text-success">{t('saved')}</p> : null}
        {error ? <p className="text-sm text-danger">{error}</p> : null}
      </CardContent>
    </Card>
  );
}
