import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useCompare } from './useCompare';

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  window.localStorage.clear();
});

describe('useCompare', () => {
  it('hydrate из пустого localStorage даёт пустой массив', () => {
    const { result } = renderHook(() => useCompare());
    expect(result.current.hydrated).toBe(true);
    expect(result.current.ids).toEqual([]);
    expect(result.current.count).toBe(0);
  });

  it('add сохраняет в localStorage и обновляет state', () => {
    const { result } = renderHook(() => useCompare());

    act(() => {
      result.current.add('id-1');
    });

    expect(result.current.ids).toEqual(['id-1']);
    expect(JSON.parse(window.localStorage.getItem('avto05:compare') ?? '[]')).toEqual([
      'id-1',
    ]);
  });

  it('две независимые инстанции хука синхронизируются между собой (pub/sub)', () => {
    const a = renderHook(() => useCompare());
    const b = renderHook(() => useCompare());

    act(() => {
      a.result.current.add('shared');
    });

    expect(a.result.current.ids).toEqual(['shared']);
    expect(b.result.current.ids).toEqual(['shared']);

    act(() => {
      b.result.current.remove('shared');
    });

    expect(a.result.current.ids).toEqual([]);
    expect(b.result.current.ids).toEqual([]);
  });

  it('toggle переключает состояние', () => {
    const { result } = renderHook(() => useCompare());
    act(() => {
      result.current.toggle('x');
    });
    expect(result.current.has('x')).toBe(true);
    act(() => {
      result.current.toggle('x');
    });
    expect(result.current.has('x')).toBe(false);
  });

  it('add возвращает false и не превышает COMPARE_MAX=4', () => {
    const { result } = renderHook(() => useCompare());

    act(() => {
      ['a', 'b', 'c', 'd'].forEach((id) => result.current.add(id));
    });
    expect(result.current.ids).toEqual(['a', 'b', 'c', 'd']);
    expect(result.current.isFull).toBe(true);

    let ok = true;
    act(() => {
      ok = result.current.add('e');
    });
    expect(ok).toBe(false);
    expect(result.current.ids).toEqual(['a', 'b', 'c', 'd']);
  });

  it('clear очищает список', () => {
    const { result } = renderHook(() => useCompare());
    act(() => {
      result.current.add('id-1');
      result.current.add('id-2');
      result.current.clear();
    });
    expect(result.current.ids).toEqual([]);
    expect(window.localStorage.getItem('avto05:compare')).toBe('[]');
  });

  it('hydrate подтягивает существующее значение из localStorage', () => {
    window.localStorage.setItem('avto05:compare', JSON.stringify(['preset']));
    const { result } = renderHook(() => useCompare());
    expect(result.current.ids).toEqual(['preset']);
  });

  it('storage event из другой вкладки обновляет state', () => {
    const { result } = renderHook(() => useCompare());

    act(() => {
      window.localStorage.setItem('avto05:compare', JSON.stringify(['from-tab-2']));
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: 'avto05:compare',
          newValue: JSON.stringify(['from-tab-2']),
        }),
      );
    });

    expect(result.current.ids).toEqual(['from-tab-2']);
  });
});
