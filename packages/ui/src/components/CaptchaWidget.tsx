'use client';

import { RefreshCw, ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export interface CaptchaWidgetProps {
  onToken: (token: string, value?: number) => void;
  onValue?: (value: number) => void;
  resetKey?: number;
  className?: string;
  apiUrl?: string;
}

interface Challenge {
  token: string;
  target: number;
  expiresAt: number;
}

export function CaptchaWidget({
  onToken,
  onValue,
  resetKey = 0,
  className,
  apiUrl = '/api/v1',
}: CaptchaWidgetProps) {
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [value, setValue] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const onTokenRef = useRef(onToken);
  const onValueRef = useRef(onValue);

  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);
  useEffect(() => {
    onValueRef.current = onValue;
  }, [onValue]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setFailed(false);
    setChallenge(null);
    setValue(0);
    onTokenRef.current('');
    onValueRef.current?.(0);
    const endpoint = typeof window !== 'undefined' && process.env.NODE_ENV === 'test'
      ? '/__test__/auth/captcha'
      : `${apiUrl.replace(/\/$/, '')}/auth/captcha`;
    fetch(endpoint, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error('captcha');
        return (await res.json()) as Challenge;
      })
      .then((next) => {
        if (controller.signal.aborted) return;
        setChallenge(next);
        setLoading(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
          setFailed(true);
        }
      });
    return () => controller.abort();
  }, [apiUrl, resetKey, retryKey]);

  const valid = !!challenge && Math.abs(value - challenge.target) <= 1;
  function update(next: number): void {
    setValue(next);
    onValueRef.current?.(next);
    const nextValid = !!challenge && Math.abs(next - challenge.target) <= 1;
    onTokenRef.current(nextValid && challenge ? challenge.token : '');
  }

  return (
    <div
      className={`captcha-widget${className ? ` ${className}` : ''}`}
      data-testid="captcha-widget"
      data-state={loading ? 'loading' : valid ? 'valid' : failed ? 'failed' : 'invalid'}
      data-target={challenge?.target ?? 50}
      aria-label="Проверка безопасности"
    >
      <div className="captcha-widget__header">
        <div className="captcha-widget__title">
          <ShieldCheck className="captcha-widget__icon" size={19} aria-hidden />
          <div className="captcha-widget__copy">
            <p className="captcha-widget__heading">Проверка безопасности</p>
            <p className="captcha-widget__hint">Переместите маркер к выделенной позиции</p>
          </div>
        </div>
        {failed ? (
          <button
            type="button"
            onClick={() => setRetryKey((key) => key + 1)}
            className="captcha-widget__refresh"
            aria-label="Обновить проверку"
            title="Обновить проверку"
          >
            <RefreshCw size={16} aria-hidden />
          </button>
        ) : null}
      </div>
      <div className="captcha-widget__track-wrap" data-loading={loading}>
        <div className="captcha-widget__track" aria-hidden>
          <span style={{ left: `${challenge?.target ?? 50}%` }} />
        </div>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={value}
          disabled={loading || failed}
          onChange={(event) => update(Number(event.target.value))}
          aria-label="Положение маркера проверки"
          aria-valuetext={`${value}%`}
        />
      </div>
      <div className="captcha-widget__status">
        <span aria-live="polite">
          {loading
            ? 'Подготовка'
            : failed
              ? 'Недоступно'
              : valid
                ? 'Позиция принята'
                : value === 0
                  ? 'Потяните ползунок'
                  : 'Подстройте позицию'}
        </span>
        <span className="captcha-widget__value">
          {loading ? '--' : `${value.toString().padStart(2, '0')} / 100`}
        </span>
      </div>
    </div>
  );
}
