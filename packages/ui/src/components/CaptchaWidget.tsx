'use client';

import { RefreshCw, ShieldCheck } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';

export interface CaptchaWidgetProps {
  onToken: (token: string) => void;
  resetKey?: number;
  className?: string;
  apiUrl?: string;
}

interface Challenge {
  id: string;
  background: string;
  piece: string;
  width: number;
  height: number;
  pieceWidth: number;
  expiresIn: number;
}

interface Pass {
  token: string;
  expiresIn: number;
}

interface DragState {
  pointerId: number;
  // Смещение указателя относительно левого края фрагмента в CSS-пикселях:
  // сохраняем точку захвата, чтобы фрагмент не «прыгал» под курсор.
  grabOffset: number;
  stageLeft: number;
  stageWidth: number;
}

type Phase = 'loading' | 'ready' | 'checking' | 'valid' | 'invalid' | 'locked' | 'failed';
type InputMode = 'pointer' | 'drag' | 'keyboard' | null;

const INVALID_PAUSE_MS = 900;
// Экранные дикторы двигают ползунок без событий указателя и клавиатуры, поэтому
// для них позиция уходит на проверку, когда её перестали менять.
const SETTLE_MS = 1200;
const STEP_KEYS = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End',
  'PageUp',
  'PageDown',
]);

class CaptchaHttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly retryAfter: number,
  ) {
    super(code);
  }
}

function field(body: unknown, key: string): unknown {
  return typeof body === 'object' && body !== null && key in body
    ? (body as Record<string, unknown>)[key]
    : undefined;
}

function isChallenge(body: unknown): body is Challenge {
  return (
    typeof field(body, 'id') === 'string' &&
    typeof field(body, 'background') === 'string' &&
    typeof field(body, 'piece') === 'string' &&
    ['width', 'height', 'pieceWidth', 'expiresIn'].every(
      (key) => typeof field(body, key) === 'number',
    )
  );
}

function isPass(body: unknown): body is Pass {
  return typeof field(body, 'token') === 'string' && typeof field(body, 'expiresIn') === 'number';
}

async function request(url: string, init: RequestInit): Promise<unknown> {
  const res = await fetch(url, { ...init, cache: 'no-store' });
  const body: unknown = await res.json().catch(() => null);
  if (res.ok) return body;
  // Retry-After не виден кросс-доменному JS, поэтому API дублирует его в теле ответа.
  const fromBody = Number(field(body, 'retryAfter'));
  const fromHeader = Number(res.headers.get('retry-after'));
  const retryAfter = fromBody > 0 ? fromBody : fromHeader > 0 ? fromHeader : 30;
  const code = field(body, 'code');
  throw new CaptchaHttpError(res.status, typeof code === 'string' ? code : '', retryAfter);
}

function formatWait(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return minutes > 0 ? `${minutes} мин ${String(rest).padStart(2, '0')} с` : `${rest} с`;
}

function statusText(phase: Phase, position: number, mode: InputMode, lockLeft: number): string {
  switch (phase) {
    case 'loading':
      return 'Загружаем картинку…';
    case 'ready':
      if (position === 0) return 'Перетащите фрагмент на картинке или потяните ползунок вправо';
      if (mode === 'keyboard') return 'Нажмите Enter, чтобы проверить';
      if (mode === 'drag') return 'Отпустите фрагмент, когда он встанет на место';
      if (mode === 'pointer') return 'Отпустите ползунок, когда фрагмент встанет на место';
      return 'Проверим, когда фрагмент остановится';
    case 'checking':
      return 'Проверяем…';
    case 'valid':
      return 'Проверка пройдена';
    case 'invalid':
      return 'Не совпало. Загружаем новую картинку';
    case 'locked':
      return `Слишком много попыток. Повторите через ${formatWait(lockLeft)}`;
    case 'failed':
      return 'Проверка недоступна. Обновите её';
  }
}

function positionFromPointer(clientX: number, drag: DragState, challenge: Challenge): number {
  if (drag.stageWidth <= 0) return 0;
  const upper = Math.max(0, challenge.width - challenge.pieceWidth);
  const pieceLeft = clientX - drag.stageLeft - drag.grabOffset;
  // Округляем до целых: ползунок шагает по 1 px, verify ждёт целый x.
  const position = (pieceLeft / drag.stageWidth) * challenge.width;
  return Math.min(upper, Math.max(0, Math.round(position)));
}

export function CaptchaWidget({
  onToken,
  resetKey = 0,
  className,
  apiUrl = '/api/v1',
}: CaptchaWidgetProps) {
  const base = apiUrl.replace(/\/$/, '');
  const headingId = useId();
  const [phase, setPhase] = useState<Phase>('loading');
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [position, setPosition] = useState(0);
  const [mode, setMode] = useState<InputMode>(null);
  const [dragging, setDragging] = useState(false);
  const [lockLeft, setLockLeft] = useState(0);
  const [lockTotal, setLockTotal] = useState(0);
  const [passTtl, setPassTtl] = useState(0);
  const [round, setRound] = useState(0);

  const onTokenRef = useRef(onToken);
  const inputRef = useRef<HTMLInputElement>(null);
  const phaseRef = useRef<Phase>('loading');
  const challengeRef = useRef<Challenge | null>(null);
  const positionRef = useRef(0);
  const modeRef = useRef<InputMode>(null);
  const dragRef = useRef<DragState | null>(null);
  const settleRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  const go = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const switchMode = useCallback((next: InputMode) => {
    modeRef.current = next;
    setMode(next);
  }, []);

  const reload = useCallback(() => {
    setRound((value) => value + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    challengeRef.current = null;
    dragRef.current = null;
    positionRef.current = 0;
    setChallenge(null);
    setPosition(0);
    setDragging(false);
    switchMode(null);
    go('loading');
    onTokenRef.current('');
    request(`${base}/auth/captcha`, { signal: controller.signal })
      .then((next) => {
        if (controller.signal.aborted) return;
        if (!isChallenge(next)) throw new Error('captcha_shape');
        challengeRef.current = next;
        setChallenge(next);
        go('ready');
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof CaptchaHttpError && error.status === 429) {
          setLockLeft(error.retryAfter);
          setLockTotal(error.retryAfter);
          go('locked');
        } else {
          go('failed');
        }
      });
    return () => {
      controller.abort();
      window.clearTimeout(settleRef.current);
    };
  }, [base, resetKey, round, go, switchMode]);

  useEffect(() => {
    if (phase === 'locked') {
      if (lockLeft <= 0) {
        reload();
        return undefined;
      }
      const tick = window.setTimeout(() => setLockLeft((value) => value - 1), 1000);
      return () => window.clearTimeout(tick);
    }
    let delay = 0;
    // Челлендж и пропуск живут ограниченное время: по истечении берём новый,
    // чтобы форма не отправила протухший токен.
    if (phase === 'ready' && challenge) delay = challenge.expiresIn * 1000;
    else if (phase === 'valid') delay = passTtl * 1000;
    else if (phase === 'invalid') delay = INVALID_PAUSE_MS;
    if (delay <= 0) return undefined;
    const timer = window.setTimeout(reload, delay);
    return () => window.clearTimeout(timer);
  }, [phase, challenge, passTtl, lockLeft, reload]);

  const commit = useCallback(async () => {
    window.clearTimeout(settleRef.current);
    const current = challengeRef.current;
    const x = positionRef.current;
    if (!current || phaseRef.current !== 'ready' || x === 0) return;
    go('checking');
    try {
      const pass = await request(`${base}/auth/captcha/verify`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: current.id, x }),
      });
      if (challengeRef.current !== current) return;
      if (!isPass(pass)) throw new Error('captcha_shape');
      setPassTtl(pass.expiresIn);
      go('valid');
      onTokenRef.current(pass.token);
    } catch (error: unknown) {
      if (challengeRef.current !== current) return;
      if (!(error instanceof CaptchaHttpError) || error.status >= 500) {
        go('failed');
      } else if (error.status === 429) {
        setLockLeft(error.retryAfter);
        setLockTotal(error.retryAfter);
        go('locked');
      } else if (error.code === 'captcha_expired') {
        reload();
      } else {
        go('invalid');
      }
    }
  }, [base, go, reload]);

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return undefined;
    // Нативный change у range срабатывает один раз — при отпускании ползунка,
    // в отличие от React onChange, который идёт на каждый пиксель. Позицию берём
    // из DOM: при клике по треку change приходит раньше, чем React обновит state.
    const onRelease = (): void => {
      if (modeRef.current !== 'pointer' || phaseRef.current !== 'ready') return;
      const next = Number(input.value);
      positionRef.current = next;
      setPosition(next);
      void commit();
    };
    input.addEventListener('change', onRelease);
    return () => input.removeEventListener('change', onRelease);
  }, [commit]);

  function handleChange(event: ChangeEvent<HTMLInputElement>): void {
    if (phaseRef.current !== 'ready') return;
    const next = Number(event.target.value);
    positionRef.current = next;
    setPosition(next);
    window.clearTimeout(settleRef.current);
    if (modeRef.current === null) {
      settleRef.current = window.setTimeout(() => void commit(), SETTLE_MS);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key === 'Enter') {
      event.preventDefault();
      void commit();
    } else if (STEP_KEYS.has(event.key)) {
      switchMode('keyboard');
    }
  }

  function handleStagePointerDown(event: ReactPointerEvent<HTMLDivElement>): void {
    const current = challengeRef.current;
    if (!current || phaseRef.current !== 'ready' || dragRef.current !== null) return;
    if (event.button !== 0 || event.isPrimary === false) return;
    const stage = event.currentTarget;
    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pieceLeft = (positionRef.current / current.width) * rect.width;
    // Экранный диктор мог запланировать свою проверку — драг её отменяет.
    window.clearTimeout(settleRef.current);
    switchMode('drag');
    dragRef.current = {
      pointerId: event.pointerId,
      grabOffset: event.clientX - rect.left - pieceLeft,
      stageLeft: rect.left,
      stageWidth: rect.width,
    };
    setDragging(true);
    // Захват держит события указателя на сцене, даже когда курсор ушёл за картинку.
    // В окружениях без Pointer Capture (например, jsdom) вызов не обязателен.
    stage.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  }

  function handleStagePointerMove(event: ReactPointerEvent<HTMLDivElement>): void {
    const drag = dragRef.current;
    const current = challengeRef.current;
    if (!drag || !current || drag.pointerId !== event.pointerId) return;
    if (phaseRef.current !== 'ready') return;
    const next = positionFromPointer(event.clientX, drag, current);
    if (next === positionRef.current) return;
    positionRef.current = next;
    setPosition(next);
  }

  function handleStagePointerUp(event: ReactPointerEvent<HTMLDivElement>): void {
    if (endDrag(event)) void commit();
  }

  function handleStagePointerCancel(event: ReactPointerEvent<HTMLDivElement>): void {
    endDrag(event);
  }

  function handleStageLostPointerCapture(event: ReactPointerEvent<HTMLDivElement>): void {
    endDrag(event);
  }

  function endDrag(event: ReactPointerEvent<HTMLDivElement>): boolean {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return false;
    dragRef.current = null;
    setDragging(false);
    try {
      event.currentTarget.releasePointerCapture?.(drag.pointerId);
    } catch {
      // Браузер уже снял захват — повторный release бросает NotFoundError.
    }
    return true;
  }

  const maxX = challenge ? challenge.width - challenge.pieceWidth : 100;
  const busy = phase === 'loading' || phase === 'locked' || phase === 'failed';

  return (
    <div
      className={`captcha-widget${className ? ` ${className}` : ''}`}
      data-testid="captcha-widget"
      data-state={phase}
      role="group"
      aria-labelledby={headingId}
    >
      <div className="captcha-widget__header">
        <div className="captcha-widget__title">
          <ShieldCheck className="captcha-widget__icon" size={19} aria-hidden />
          <div className="captcha-widget__copy">
            <p id={headingId} className="captcha-widget__heading">
              Проверка безопасности
            </p>
            <p className="captcha-widget__hint">
              Перетащите фрагмент на картинке или сдвиньте ползунок, чтобы он встал в вырез такой же
              формы.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={reload}
          disabled={phase === 'locked'}
          className="captcha-widget__refresh"
          aria-label="Показать другую картинку"
          title="Показать другую картинку"
        >
          <RefreshCw size={16} aria-hidden />
        </button>
      </div>
      <div
        className="captcha-widget__stage"
        data-state={phase}
        data-testid="captcha-stage"
        data-dragging={dragging ? 'true' : undefined}
        style={challenge ? { aspectRatio: `${challenge.width} / ${challenge.height}` } : undefined}
        aria-hidden
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUp}
        onPointerCancel={handleStagePointerCancel}
        onLostPointerCapture={handleStageLostPointerCapture}
      >
        {challenge ? (
          <>
            <img
              className="captcha-widget__background"
              src={challenge.background}
              alt=""
              draggable={false}
            />
            <img
              className="captcha-widget__piece"
              src={challenge.piece}
              alt=""
              draggable={false}
              data-state={phase}
              style={{
                left: `${(position / challenge.width) * 100}%`,
                width: `${(challenge.pieceWidth / challenge.width) * 100}%`,
              }}
            />
          </>
        ) : null}
      </div>
      <div className="captcha-widget__track-wrap" data-busy={busy}>
        <div className="captcha-widget__track" aria-hidden />
        <input
          ref={inputRef}
          type="range"
          min={0}
          max={maxX}
          step={1}
          value={position}
          aria-disabled={phase !== 'ready'}
          aria-label="Положение фрагмента пазла"
          aria-valuetext={`${Math.round((position / maxX) * 100)}%`}
          onPointerDown={() => switchMode('pointer')}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
        />
      </div>
      <p className="captcha-widget__status" data-state={phase} aria-live="polite">
        {phase === 'locked' ? (
          <>
            {/* Живой регион зачитывал бы отсчёт каждую секунду,
                поэтому вслух объявляем только начало блокировки. */}
            <span className="sr-only">{statusText(phase, position, mode, lockTotal)}</span>
            <span aria-hidden>{statusText(phase, position, mode, lockLeft)}</span>
          </>
        ) : (
          statusText(phase, position, mode, lockLeft)
        )}
      </p>
    </div>
  );
}
