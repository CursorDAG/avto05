import { CaptchaWidget } from '@avto05/ui';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

const API = 'http://localhost:4000/v1';
const fetchMock = vi.mocked(globalThis.fetch);
const READY_HINT = 'Перетащите фрагмент на картинке или потяните ползунок вправо';

function jsonResponse(status: number, body: unknown): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/problem+json' },
    }),
  );
}

function challengeRequests(): number {
  return fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/auth/captcha')).length;
}

function verifyBodies(): unknown[] {
  return fetchMock.mock.calls
    .filter(([url]) => String(url).endsWith('/auth/captcha/verify'))
    .map(([, init]) => JSON.parse(String(init?.body)) as unknown);
}

async function renderReady(): Promise<{ widget: HTMLElement; slider: HTMLElement; onToken: Mock }> {
  const onToken = vi.fn();
  render(<CaptchaWidget apiUrl={`${API}/`} onToken={onToken} />);
  const widget = screen.getByTestId('captcha-widget');
  await waitFor(() => expect(widget).toHaveAttribute('data-state', 'ready'));
  return { widget, slider: screen.getByRole('slider', { name: /положение фрагмента/i }), onToken };
}

function stageOf(widget: HTMLElement): HTMLElement {
  const stage = widget.querySelector<HTMLElement>('[data-testid="captcha-stage"]');
  if (!stage) throw new Error('captcha_stage_not_found');
  return stage;
}

function mockStageWidth(stage: HTMLElement, width = 320): void {
  vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, width, 160));
}

type DragEventType = 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel';

// jsdom не реализует PointerEvent, поэтому координаты и pointerId кладём в MouseEvent:
// React синтезирует pointer-событие по типу нативного события.
function firePointer(target: HTMLElement, type: DragEventType, clientX: number): void {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, button: 0 });
  Object.defineProperty(event, 'pointerId', { value: 1 });
  Object.defineProperty(event, 'pointerType', { value: 'mouse' });
  Object.defineProperty(event, 'isPrimary', { value: true });
  fireEvent(target, event);
}

beforeEach(() => {
  fetchMock.mockClear();
});

describe('CaptchaWidget', () => {
  it('показывает картинку от API и не содержит ответа в DOM', async () => {
    const { widget, slider, onToken } = await renderReady();
    expect(onToken).toHaveBeenCalledWith('');
    expect(fetchMock).toHaveBeenCalledWith(`${API}/auth/captcha`, expect.anything());
    const images = widget.querySelectorAll('img');
    expect(images).toHaveLength(2);
    expect(slider).toHaveAttribute('max', '248');
    expect(slider).toHaveAttribute('aria-disabled', 'false');
    expect(widget.querySelector('[data-target]')).toBeNull();
    expect(widget.innerHTML).not.toMatch(/target/i);
    expect(screen.getByText(READY_HINT)).toBeInTheDocument();
    expect(widget.querySelector('.captcha-widget__hint')).toHaveTextContent(
      'Перетащите фрагмент на картинке или сдвиньте ползунок',
    );
  });

  it('Enter отправляет позицию на проверку и передаёт одноразовый токен форме', async () => {
    const { widget, slider, onToken } = await renderReady();
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    fireEvent.change(slider, { target: { value: '131' } });
    expect(screen.getByText('Нажмите Enter, чтобы проверить')).toBeInTheDocument();
    fireEvent.keyDown(slider, { key: 'Enter' });
    await waitFor(() => expect(widget).toHaveAttribute('data-state', 'valid'));
    expect(verifyBodies()).toEqual([{ id: 'test-challenge-id-0001', x: 131 }]);
    expect(onToken).toHaveBeenLastCalledWith('test-captcha-token');
    expect(screen.getByText('Проверка пройдена')).toBeInTheDocument();
  });

  it('при отпускании ползунка проверяет позицию один раз', async () => {
    const { widget, slider } = await renderReady();
    fireEvent.pointerDown(slider);
    fireEvent.input(slider, { target: { value: '90' } });
    fireEvent.input(slider, { target: { value: '150' } });
    fireEvent.change(slider, { target: { value: '150' } });
    await waitFor(() => expect(widget).toHaveAttribute('data-state', 'valid'));
    expect(verifyBodies()).toEqual([{ id: 'test-challenge-id-0001', x: 150 }]);
  });

  it('без указателя и клавиатуры (экранный диктор) проверяет после паузы', async () => {
    const { widget, slider } = await renderReady();
    fireEvent.change(slider, { target: { value: '60' } });
    expect(widget).toHaveAttribute('data-state', 'ready');
    await waitFor(() => expect(widget).toHaveAttribute('data-state', 'valid'), { timeout: 2500 });
    expect(verifyBodies()).toEqual([{ id: 'test-challenge-id-0001', x: 60 }]);
  });

  it('при неверной позиции показывает ошибку и берёт новый челлендж', async () => {
    const { widget, slider, onToken } = await renderReady();
    fetchMock.mockImplementationOnce(() =>
      jsonResponse(400, { status: 400, code: 'captcha_invalid' }),
    );
    fireEvent.change(slider, { target: { value: '40' } });
    fireEvent.keyDown(slider, { key: 'Enter' });
    await waitFor(() => expect(widget).toHaveAttribute('data-state', 'invalid'));
    expect(screen.getByText(/не совпало/i)).toBeInTheDocument();
    await waitFor(() => expect(widget).toHaveAttribute('data-state', 'ready'), { timeout: 2500 });
    expect(challengeRequests()).toBe(2);
    expect(onToken).not.toHaveBeenCalledWith(expect.stringMatching(/.+/));
  });

  it('при блокировке показывает обратный отсчёт и не даёт взять новую картинку', async () => {
    const { widget, slider } = await renderReady();
    fetchMock.mockImplementationOnce(() =>
      jsonResponse(429, { status: 429, code: 'captcha_locked', retryAfter: 90 }),
    );
    fireEvent.change(slider, { target: { value: '40' } });
    fireEvent.keyDown(slider, { key: 'Enter' });
    await waitFor(() => expect(widget).toHaveAttribute('data-state', 'locked'));
    const [spoken, shown] = screen.getAllByText(/повторите через 1 мин 30 с/i);
    expect(spoken).not.toHaveAttribute('aria-hidden');
    expect(shown).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByRole('button', { name: 'Показать другую картинку' })).toBeDisabled();
    expect(slider).toHaveAttribute('aria-disabled', 'true');
    fireEvent.change(slider, { target: { value: '80' } });
    fireEvent.keyDown(slider, { key: 'Enter' });
    expect(verifyBodies()).toHaveLength(1);
    // Секунды тикают только на экране: объявление для экранного диктора остаётся прежним.
    await waitFor(() => expect(shown).toHaveTextContent('1 мин 29 с'), { timeout: 2000 });
    expect(spoken).toHaveTextContent('1 мин 30 с');
  });

  it('при сбое API сообщает, что проверка недоступна', async () => {
    const { widget, slider } = await renderReady();
    fetchMock.mockImplementationOnce(() => jsonResponse(503, { status: 503, code: 'internal' }));
    fireEvent.change(slider, { target: { value: '40' } });
    fireEvent.keyDown(slider, { key: 'Enter' });
    await waitFor(() => expect(widget).toHaveAttribute('data-state', 'failed'));
    expect(screen.getByText(/проверка недоступна/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Показать другую картинку' }));
    await waitFor(() => expect(widget).toHaveAttribute('data-state', 'ready'));
  });

  it('игнорирует ответ проверки, пришедший после смены картинки', async () => {
    const { widget, slider, onToken } = await renderReady();
    let release: (value: Response) => void = () => undefined;
    fetchMock.mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    );
    fireEvent.change(slider, { target: { value: '40' } });
    fireEvent.keyDown(slider, { key: 'Enter' });
    await waitFor(() => expect(widget).toHaveAttribute('data-state', 'checking'));
    fireEvent.click(screen.getByRole('button', { name: 'Показать другую картинку' }));
    await waitFor(() => expect(challengeRequests()).toBe(2));
    await waitFor(() => expect(widget).toHaveAttribute('data-state', 'ready'));
    release(
      new Response(JSON.stringify({ token: 'stale-token', expiresIn: 300 }), { status: 200 }),
    );
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(onToken).not.toHaveBeenCalledWith('stale-token');
    expect(widget).toHaveAttribute('data-state', 'ready');
  });

  it('перетаскивание фрагмента по картинке двигает его и отправляет verify', async () => {
    const { widget } = await renderReady();
    const stage = stageOf(widget);
    mockStageWidth(stage);
    firePointer(stage, 'pointerdown', 100);
    expect(stage).toHaveAttribute('data-dragging', 'true');
    firePointer(stage, 'pointermove', 160);
    firePointer(stage, 'pointermove', 231);
    firePointer(stage, 'pointerup', 231);
    // Повторный pointerup не должен запустить вторую проверку.
    firePointer(stage, 'pointerup', 231);
    await waitFor(() => expect(widget).toHaveAttribute('data-state', 'valid'));
    expect(verifyBodies()).toEqual([{ id: 'test-challenge-id-0001', x: 131 }]);
    expect(stage).not.toHaveAttribute('data-dragging', 'true');
  });

  it('не отправляет verify, если drag не сдвинул фрагмент', async () => {
    const { widget } = await renderReady();
    const stage = stageOf(widget);
    mockStageWidth(stage);
    firePointer(stage, 'pointerdown', 100);
    firePointer(stage, 'pointerup', 100);
    expect(verifyBodies()).toHaveLength(0);
    expect(widget).toHaveAttribute('data-state', 'ready');
    expect(screen.getByText(READY_HINT)).toBeInTheDocument();
  });

  it('drag не выводит фрагмент за правую границу картинки', async () => {
    const { widget } = await renderReady();
    const stage = stageOf(widget);
    mockStageWidth(stage);
    firePointer(stage, 'pointerdown', 50);
    firePointer(stage, 'pointermove', 5000);
    firePointer(stage, 'pointerup', 5000);
    await waitFor(() => expect(widget).toHaveAttribute('data-state', 'valid'));
    expect(verifyBodies()).toEqual([{ id: 'test-challenge-id-0001', x: 248 }]);
  });

  it('drag продолжает позицию ползунка и пересчитывает смещение по ширине сцены', async () => {
    const { widget, slider } = await renderReady();
    const stage = stageOf(widget);
    mockStageWidth(stage, 640);
    fireEvent.change(slider, { target: { value: '100' } });
    firePointer(stage, 'pointerdown', 300);
    firePointer(stage, 'pointermove', 400);
    firePointer(stage, 'pointerup', 400);
    await waitFor(() => expect(widget).toHaveAttribute('data-state', 'valid'));
    expect(verifyBodies()).toEqual([{ id: 'test-challenge-id-0001', x: 150 }]);
  });

  it('игнорирует drag, пока другая проверка уже выполняется', async () => {
    const { widget, slider } = await renderReady();
    let release: (value: Response) => void = () => undefined;
    fetchMock.mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    );
    fireEvent.change(slider, { target: { value: '40' } });
    fireEvent.keyDown(slider, { key: 'Enter' });
    await waitFor(() => expect(widget).toHaveAttribute('data-state', 'checking'));
    const stage = stageOf(widget);
    mockStageWidth(stage);
    firePointer(stage, 'pointerdown', 10);
    firePointer(stage, 'pointermove', 150);
    firePointer(stage, 'pointerup', 150);
    expect(verifyBodies()).toHaveLength(1);
    release(
      new Response(JSON.stringify({ token: 'test-captcha-token', expiresIn: 300 }), {
        status: 200,
      }),
    );
    await waitFor(() => expect(widget).toHaveAttribute('data-state', 'valid'));
  });
});
