import { randomInt } from 'node:crypto';

import sharp from 'sharp';

export const PUZZLE_WIDTH = 320;
export const PUZZLE_HEIGHT = 160;

const BODY = 44;
const KNOB_R = 7;
const KNOB_HALF_CHORD = 5;
const KNOB_OUT = KNOB_R + Math.sqrt(KNOB_R ** 2 - KNOB_HALF_CHORD ** 2);
const PAD = Math.ceil(KNOB_OUT) + 2;
export const PIECE_SIZE = BODY + 2 * PAD;

// Слева от цели должно оставаться место: иначе «не двигать ползунок» попадало бы в допуск.
const MIN_TARGET_X = 70;
const MAX_TARGET_X = PUZZLE_WIDTH - PIECE_SIZE - 4;
const MIN_DECOY_DISTANCE = PIECE_SIZE + 6;

export interface CaptchaPuzzle {
  background: Buffer;
  piece: Buffer;
  targetX: number;
  pieceY: number;
}

function piecePath(): string {
  const a = PAD;
  const b = PAD + BODY;
  const mid = PAD + BODY / 2;
  return [
    `M ${a} ${a}`,
    `L ${mid - KNOB_HALF_CHORD} ${a}`,
    `A ${KNOB_R} ${KNOB_R} 0 1 1 ${mid + KNOB_HALF_CHORD} ${a}`,
    `L ${b} ${a}`,
    `L ${b} ${mid - KNOB_HALF_CHORD}`,
    `A ${KNOB_R} ${KNOB_R} 0 1 1 ${b} ${mid + KNOB_HALF_CHORD}`,
    `L ${b} ${b}`,
    `L ${a} ${b}`,
    'Z',
  ].join(' ');
}

const PIECE_PATH = piecePath();
const CENTER = PIECE_SIZE / 2;

function hsl(h: number, s: number, l: number): string {
  return `hsl(${h}, ${s}%, ${l}%)`;
}

// Сцена — в брендовых тонах (синий логотипа, горный зелёный, бирюза): раньше
// hue был случайным по всему кругу, и капча выбивалась из палитры сайта.
const BRAND_HUES = [205, 196, 186, 154, 142] as const;

function sceneSvg(): string {
  const hue = (BRAND_HUES[randomInt(0, BRAND_HUES.length)]! + randomInt(-12, 13) + 360) % 360;
  const shapes: string[] = [];
  for (let i = 0; i < 16; i++) {
    const h = (hue + randomInt(-35, 36) + 360) % 360;
    const fill = hsl(h, randomInt(35, 75), randomInt(35, 72));
    const opacity = (randomInt(30, 80) / 100).toFixed(2);
    const x = randomInt(-20, PUZZLE_WIDTH + 20);
    const y = randomInt(-20, PUZZLE_HEIGHT + 20);
    const kind = randomInt(0, 3);
    if (kind === 0) {
      shapes.push(
        `<circle cx="${x}" cy="${y}" r="${randomInt(10, 46)}" fill="${fill}" fill-opacity="${opacity}"/>`,
      );
    } else if (kind === 1) {
      const w = randomInt(18, 90);
      const hgt = randomInt(12, 60);
      shapes.push(
        `<rect x="${x}" y="${y}" width="${w}" height="${hgt}" rx="${randomInt(0, 12)}" fill="${fill}" fill-opacity="${opacity}" transform="rotate(${randomInt(0, 180)} ${x + w / 2} ${y + hgt / 2})"/>`,
      );
    } else {
      const points = Array.from(
        { length: 3 },
        () => `${x + randomInt(-45, 46)},${y + randomInt(-45, 46)}`,
      ).join(' ');
      shapes.push(`<polygon points="${points}" fill="${fill}" fill-opacity="${opacity}"/>`);
    }
  }
  for (let i = 0; i < 5; i++) {
    const stroke = hsl((hue + randomInt(-55, 56) + 360) % 360, 40, randomInt(25, 85));
    const y0 = randomInt(0, PUZZLE_HEIGHT);
    const y1 = randomInt(0, PUZZLE_HEIGHT);
    shapes.push(
      `<path d="M -10 ${y0} C ${randomInt(40, 140)} ${randomInt(-40, 200)}, ${randomInt(180, 280)} ${randomInt(-40, 200)}, ${PUZZLE_WIDTH + 10} ${y1}" stroke="${stroke}" stroke-width="${randomInt(2, 7)}" stroke-opacity="0.55" fill="none"/>`,
    );
  }
  for (let i = 0; i < 70; i++) {
    shapes.push(
      `<circle cx="${randomInt(0, PUZZLE_WIDTH)}" cy="${randomInt(0, PUZZLE_HEIGHT)}" r="${randomInt(1, 3)}" fill="${randomInt(0, 2) ? '#ffffff' : '#0f172a'}" fill-opacity="0.35"/>`,
    );
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${PUZZLE_WIDTH}" height="${PUZZLE_HEIGHT}" viewBox="0 0 ${PUZZLE_WIDTH} ${PUZZLE_HEIGHT}">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
<stop offset="0" stop-color="${hsl(hue, 55, 62)}"/><stop offset="1" stop-color="${hsl((hue + randomInt(20, 70)) % 360, 50, 45)}"/>
</linearGradient></defs>
<rect width="${PUZZLE_WIDTH}" height="${PUZZLE_HEIGHT}" fill="url(#g)"/>
${shapes.join('\n')}
</svg>`;
}

function pickDecoyX(targetX: number): number {
  const left: [number, number] = [MIN_TARGET_X, targetX - MIN_DECOY_DISTANCE];
  const right: [number, number] = [targetX + MIN_DECOY_DISTANCE, MAX_TARGET_X];
  const ranges = [left, right].filter(([lo, hi]) => hi >= lo);
  const [lo, hi] = ranges[randomInt(0, ranges.length)] as [number, number];
  return randomInt(lo, hi + 1);
}

// Ложное гнездо развёрнуто на 180°: человек видит, что выступы смотрят в другую
// сторону, а бот, ищущий «самое тёмное пятно», промахивается и копит блокировку.
function holesSvg(targetX: number, decoyX: number, y: number, decoyY: number): string {
  const style =
    'fill="#0f172a" fill-opacity="0.5" stroke="#ffffff" stroke-opacity="0.85" stroke-width="1.5"';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${PUZZLE_WIDTH}" height="${PUZZLE_HEIGHT}">
<path d="${PIECE_PATH}" transform="translate(${targetX} ${y})" ${style}/>
<path d="${PIECE_PATH}" transform="translate(${decoyX} ${decoyY}) rotate(180 ${CENTER} ${CENTER})" ${style}/>
</svg>`;
}

function maskSvg(): Buffer {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${PIECE_SIZE}" height="${PIECE_SIZE}"><path d="${PIECE_PATH}" fill="#000"/></svg>`,
  );
}

function outlineSvg(): Buffer {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${PIECE_SIZE}" height="${PIECE_SIZE}"><path d="${PIECE_PATH}" fill="none" stroke="#0f172a" stroke-opacity="0.35" stroke-width="3"/><path d="${PIECE_PATH}" fill="none" stroke="#ffffff" stroke-width="1.5"/></svg>`,
  );
}

export async function renderPuzzle(): Promise<CaptchaPuzzle> {
  const targetX = randomInt(MIN_TARGET_X, MAX_TARGET_X + 1);
  const pieceY = randomInt(4, PUZZLE_HEIGHT - PIECE_SIZE - 4 + 1);
  const decoyX = pickDecoyX(targetX);
  const decoyY = Math.min(PUZZLE_HEIGHT - PIECE_SIZE - 4, Math.max(4, pieceY + randomInt(-14, 15)));

  const scene = await sharp(Buffer.from(sceneSvg())).png().toBuffer();

  const region = await sharp(scene)
    .extract({ left: targetX, top: pieceY, width: PIECE_SIZE, height: PIECE_SIZE })
    .png()
    .toBuffer();
  const pieceTile = await sharp(region)
    .ensureAlpha()
    .composite([
      { input: maskSvg(), blend: 'dest-in' },
      { input: outlineSvg(), blend: 'over' },
    ])
    .png()
    .toBuffer();

  // Кусок отдаётся полосой во всю высоту картинки: клиенту остаётся двигать его
  // только по X, а Y не нужно передавать отдельным полем.
  const piece = await sharp({
    create: {
      width: PIECE_SIZE,
      height: PUZZLE_HEIGHT,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: pieceTile, left: 0, top: pieceY }])
    .png({ compressionLevel: 9 })
    .toBuffer();

  const background = await sharp(scene)
    .composite([{ input: Buffer.from(holesSvg(targetX, decoyX, pieceY, decoyY)), left: 0, top: 0 }])
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 72, mozjpeg: true })
    .toBuffer();

  return { background, piece, targetX, pieceY };
}
