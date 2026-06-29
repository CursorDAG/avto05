import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';

import { GibddService } from '../gibdd.service.js';

describe('GibddService.links', () => {
  it('возвращает 4 чека для валидного VIN', () => {
    const svc = new GibddService();
    const res = svc.links('WBADT43452G296403');
    expect(res.vin).toBe('WBADT43452G296403');
    expect(res.checks).toHaveLength(4);
    expect(res.checks.map((c) => c.id)).toEqual([
      'history',
      'accidents',
      'wanted',
      'restrictions',
    ]);
    for (const c of res.checks) {
      expect(c.deepLink).toMatch(/^https:\/\/xn--90adear\.xn--p1ai\/check\/auto$/);
      expect(c.requiresUserCaptcha).toBe(true);
      expect(c.title.length).toBeGreaterThan(0);
      expect(c.description.length).toBeGreaterThan(0);
    }
    expect(res.meta).toEqual({
      source: 'гибдд.рф (official public service)',
      free: true,
      ourCost: 0,
    });
  });

  it('нормализует VIN (trim + uppercase)', () => {
    const svc = new GibddService();
    const res = svc.links('  wbadt43452g296403  ');
    expect(res.vin).toBe('WBADT43452G296403');
  });

  it('400 при VIN неправильной длины', () => {
    const svc = new GibddService();
    expect(() => svc.links('WBADT43452G29640')).toThrow(BadRequestException);
  });

  it('400 при запрещённой букве I/O/Q', () => {
    const svc = new GibddService();
    expect(() => svc.links('WBIDT43452G296403')).toThrow(BadRequestException);
    expect(() => svc.links('WBAOT43452G296403')).toThrow(BadRequestException);
    expect(() => svc.links('WBAQT43452G296403')).toThrow(BadRequestException);
  });
});
