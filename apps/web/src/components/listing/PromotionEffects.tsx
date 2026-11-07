'use client';

import { useEffect, useRef, useState } from 'react';

function finePointer(): boolean {
  return (
    typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches
  );
}

function reducedMotion(): boolean {
  return (
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/**
 * Обратный отсчёт платного «Срочно». Считается на клиенте, чтобы не
 * расходиться с серверным рендером: до монтирования показываем «—».
 */
export function usePromotionCountdown(endsAt: string | null): string | null {
  const [left, setLeft] = useState<string | null>(null);

  useEffect(() => {
    if (!endsAt) {
      setLeft(null);
      return;
    }
    const end = new Date(endsAt).getTime();
    if (Number.isNaN(end)) {
      setLeft(null);
      return;
    }
    const tick = () => {
      const diff = end - Date.now();
      if (diff <= 0) {
        setLeft(null);
        return;
      }
      const total = Math.floor(diff / 1000);
      const hours = Math.floor(total / 3600);
      const minutes = Math.floor((total % 3600) / 60);
      const seconds = total % 60;
      setLeft(
        hours > 0
          ? `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
          : `${minutes}:${String(seconds).padStart(2, '0')}`,
      );
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [endsAt]);

  return left;
}

/**
 * Искры платного «Срочно»: только на устройствах с мышью и без
 * prefers-reduced-motion. На тач-устройствах остаётся статичное свечение
 * рамки — см. PromotionBadge/классы карточки.
 */
export function PromotionSparks({ active }: { active: boolean }) {
  const layerRef = useRef<HTMLDivElement | null>(null);
  const stopRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const layer = layerRef.current;
    const enabled = active && finePointer() && !reducedMotion();
    if (!enabled || !layer) {
      stopRef.current?.();
      stopRef.current = null;
      return;
    }

    let running = true;
    const timers: number[] = [];

    const spawn = () => {
      if (!running || !layer) return;
      const width = layer.clientWidth;
      const height = layer.clientHeight;
      const edge = Math.floor(Math.random() * 4);
      let x = 0;
      let y = 0;
      let angle = 0;
      if (edge === 0) {
        x = randomBetween(0, width);
        angle = -Math.PI / 2;
      } else if (edge === 1) {
        x = width;
        y = randomBetween(0, height);
        angle = 0;
      } else if (edge === 2) {
        x = randomBetween(0, width);
        y = height;
        angle = Math.PI / 2;
      } else {
        y = randomBetween(0, height);
        angle = Math.PI;
      }
      angle += randomBetween(-0.85, 0.85);
      const distance = randomBetween(45, 150);
      const dx = Math.cos(angle) * distance;
      const dy = Math.sin(angle) * distance - randomBetween(8, 38);
      const size = randomBetween(3, 7);
      const duration = randomBetween(750, 1600);

      const spark = document.createElement('i');
      spark.style.position = 'absolute';
      spark.style.left = `${x}px`;
      spark.style.top = `${y}px`;
      spark.style.width = `${size}px`;
      spark.style.height = `${size}px`;
      spark.style.borderRadius = '9999px';
      spark.style.pointerEvents = 'none';
      spark.style.background =
        'radial-gradient(circle, #fff 0%, #FFE9A8 28%, #FFB020 58%, #FF5A1F 100%)';
      spark.style.boxShadow =
        '0 0 5px 1px rgb(255 190 90 / .95), 0 0 13px 3px rgb(255 110 20 / .4)';
      layer.appendChild(spark);

      const animation = spark.animate(
        [
          { transform: 'translate(-50%,-50%) scale(.35)', opacity: 0 },
          { opacity: 1, offset: 0.14 },
          { opacity: 0.9, offset: 0.55 },
          {
            transform: `translate(calc(-50% + ${dx.toFixed(1)}px), calc(-50% + ${dy.toFixed(1)}px)) scale(1.12)`,
            opacity: 0,
          },
        ],
        { duration, easing: 'cubic-bezier(.18,.62,.35,1)' },
      );
      animation.onfinish = () => spark.remove();
    };

    const loop = () => {
      if (!running) return;
      const count = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < count; i += 1) spawn();
      timers.push(window.setTimeout(loop, randomBetween(55, 190)));
    };
    const burst = 10 + Math.floor(Math.random() * 6);
    for (let i = 0; i < burst; i += 1) {
      timers.push(window.setTimeout(spawn, i * randomBetween(20, 55)));
    }
    loop();

    const stop = () => {
      running = false;
      timers.forEach((id) => window.clearTimeout(id));
      layer.replaceChildren();
    };
    stopRef.current = stop;
    return stop;
  }, [active]);

  return (
    <div
      ref={layerRef}
      aria-hidden
      className="pointer-events-none absolute inset-0 z-20 overflow-visible"
    />
  );
}
