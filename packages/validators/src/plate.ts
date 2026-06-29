import { z } from "zod";
import "./common.js";

const CYR_TO_LAT: Record<string, string> = {
  А: "A",
  В: "B",
  Е: "E",
  К: "K",
  М: "M",
  Н: "H",
  О: "O",
  Р: "P",
  С: "C",
  Т: "T",
  У: "Y",
  Х: "X",
};

export const PLATE_RU_REGEX = /^[ABEKMHOPCTYX]\d{3}[ABEKMHOPCTYX]{2}\d{2,3}$/;

export function normalizePlateRu(raw: string): string {
  const upper = raw.replace(/\s+/g, "").toUpperCase();
  let out = "";
  for (const ch of upper) {
    out += CYR_TO_LAT[ch] ?? ch;
  }
  return out;
}

export const PlateRu = z
  .string()
  .trim()
  .transform(normalizePlateRu)
  .pipe(
    z
      .string()
      .regex(
        PLATE_RU_REGEX,
        "Госномер должен соответствовать ГОСТ Р 50577-2018 (например, A123BC77)",
      ),
  )
  .openapi({
    description:
      "Российский регистрационный знак автомобиля (ГОСТ Р 50577-2018). " +
      "Нормализуется к латинице. Допустимы буквы A, B, E, K, M, H, O, P, C, T, Y, X.",
    example: "A123BC77",
  });

export const PlateRuParam = z.object({ plate: PlateRu }).openapi("PlateRuParam");
