import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  RECENTLY_VIEWED_LOCAL_MAX,
  clearRecentlyViewedLocal,
  pushRecentlyViewedLocal,
  readRecentlyViewedLocal,
  useRecentlyViewedLocal,
} from './useRecentlyViewed';

const KEY = 'avto05:recently-viewed';

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  window.localStorage.clear();
});

describe('useRecentlyViewedLocal', () => {
  it('hydrate из пустого localStorage даёт пустой массив', () => {
    const { result } = renderHook(() => useRecentlyViewedLocal());
    expect(result.current.hydrated).toBe(true);
    expect(result.current.items).toEqual([]);
  });

  it('push сохраняет id в начало и пишет в localStorage', () => {
    const { result } = renderHook(() => useRecentlyViewedLocal());

    act(() => {
      result.current.push('id-1');
      result.current.push('id-2');
    });

    expect(result.current.items).toEqual(['id-2', 'id-1']);
    const stored = JSON.parse(window.localStorage.getItem(KEY) ?? '[]') as Array<{
      id: string;
      viewedAt: number;
    }>;
    expect(stored.map((e) => e.id)).toEqual(['id-2', 'id-1']);
    expect(typeof stored[0]!.viewedAt).toBe('number');
  });

  it('push дедупает: повторный push поднимает id в начало без дубликата', () => {
    const { result } = renderHook(() => useRecentlyViewedLocal());

    act(() => {
      result.current.push('a');
      result.current.push('b');
      result.current.push('c');
      result.current.push('a');
    });

    expect(result.current.items).toEqual(['a', 'c', 'b']);
  });

  it(`push не превышает max=${RECENTLY_VIEWED_LOCAL_MAX}`, () => {
    const { result } = renderHook(() => useRecentlyViewedLocal());

    act(() => {
      for (let i = 0; i < RECENTLY_VIEWED_LOCAL_MAX + 5; i++) {
        result.current.push(`id-${i}`);
      }
    });

    expect(result.current.items).toHaveLength(RECENTLY_VIEWED_LOCAL_MAX);
    // Самый свежий — первый
    expect(result.current.items[0]).toBe(
      `id-${RECENTLY_VIEWED_LOCAL_MAX + 4}`,
    );
  });

  it('clear очищает список', () => {
    const { result } = renderHook(() => useRecentlyViewedLocal());
    act(() => {
      result.current.push('x');
      result.current.push('y');
      result.current.clear();
    });
    expect(result.current.items).toEqual([]);
    expect(window.localStorage.getItem(KEY)).toBe('[]');
  });

  it('corrupt JSON → сбрасывает и стартует с пустого', () => {
    window.localStorage.setItem(KEY, '{not-json');
    const { result } = renderHook(() => useRecentlyViewedLocal());
    expect(result.current.items).toEqual([]);
    expect(result.current.hydrated).toBe(true);
  });

  it('не-массив в storage → сбрасывает ключ', () => {
    window.localStorage.setItem(KEY, JSON.stringify({ foo: 'bar' }));
    const { result } = renderHook(() => useRecentlyViewedLocal());
    expect(result.current.items).toEqual([]);
    expect(window.localStorage.getItem(KEY)).toBeNull();
  });

  it('элементы без валидной структуры отфильтровываются', () => {
    window.localStorage.setItem(
      KEY,
      JSON.stringify([
        { id: 'ok', viewedAt: 1 },
        { id: '', viewedAt: 2 },
        { id: 'no-ts' },
        'string-not-object',
        { id: 'ok2', viewedAt: 'not-number' },
      ]),
    );
    const { result } = renderHook(() => useRecentlyViewedLocal());
    expect(result.current.items).toEqual(['ok']);
  });

  it('pushRecentlyViewedLocal utility работает вне React', () => {
    pushRecentlyViewedLocal('util-1');
    pushRecentlyViewedLocal('util-2');
    expect(readRecentlyViewedLocal().map((e) => e.id)).toEqual([
      'util-2',
      'util-1',
    ]);
  });

  it('clearRecentlyViewedLocal utility — очищает storage', () => {
    pushRecentlyViewedLocal('util-1');
    clearRecentlyViewedLocal();
    expect(readRecentlyViewedLocal()).toEqual([]);
  });

  it('две инстанции хука синхронизируются через pub/sub', () => {
    const a = renderHook(() => useRecentlyViewedLocal());
    const b = renderHook(() => useRecentlyViewedLocal());

    act(() => {
      a.result.current.push('shared');
    });

    expect(a.result.current.items).toEqual(['shared']);
    expect(b.result.current.items).toEqual(['shared']);
  });
});
