const ERROR_TEXT: Record<string, string> = {
  validation: 'Проверьте поля формы: часть значений не прошла валидацию.',
  required: 'Заполните обязательные поля.',
  invalid_year: 'Год должен быть числом от 1950 до 2027.',
  invalid_year_range: 'Год окончания не может быть раньше года начала выпуска.',
  forbidden: 'Недостаточно прав: изменять каталог могут только ADMIN и SUPERADMIN.',
  not_found: 'Запись не найдена — возможно, её уже удалили. Обновите страницу.',
  conflict: 'Конфликт данных: запись уже существует или ещё используется.',
  bad_request: 'Некорректный запрос. Проверьте поля.',
  brand_slug_taken: 'Бренд с таким slug уже существует.',
  brand_has_models: 'Нельзя удалить бренд: сначала удалите его модели.',
  brand_has_listings: 'Нельзя удалить бренд: к нему привязаны объявления.',
  brand_has_part_compat: 'Нельзя удалить бренд: он используется в совместимости запчастей.',
  brand_not_found: 'Бренд не найден.',
  model_slug_taken: 'У этого бренда уже есть модель с таким slug.',
  model_has_generations: 'Нельзя удалить модель: сначала удалите её поколения.',
  model_has_listings: 'Нельзя удалить модель: к ней привязаны объявления.',
  model_has_part_compat: 'Нельзя удалить модель: она используется в совместимости запчастей.',
  model_not_found: 'Модель не найдена.',
  generation_name_taken: 'У этой модели уже есть поколение с таким названием.',
  generation_has_trims: 'Нельзя удалить поколение: сначала удалите его комплектации.',
  generation_has_listings: 'Нельзя удалить поколение: к нему привязаны объявления.',
  generation_has_part_compat:
    'Нельзя удалить поколение: оно используется в совместимости запчастей.',
  generation_not_found: 'Поколение не найдено.',
  trim_name_taken: 'У этого поколения уже есть комплектация с таким названием.',
  trim_has_listings: 'Нельзя удалить комплектацию: к ней привязаны объявления.',
  trim_not_found: 'Комплектация не найдена.',
};

const OK_TEXT: Record<string, string> = {
  brand_created: 'Бренд добавлен.',
  brand_updated: 'Бренд сохранён.',
  brand_deleted: 'Бренд удалён.',
  model_created: 'Модель добавлена.',
  model_updated: 'Модель сохранена.',
  model_deleted: 'Модель удалена.',
  generation_created: 'Поколение добавлено.',
  generation_updated: 'Поколение сохранено.',
  generation_deleted: 'Поколение удалено.',
  trim_created: 'Комплектация добавлена.',
  trim_updated: 'Комплектация сохранена.',
  trim_deleted: 'Комплектация удалена.',
};

export function catalogErrorText(code: string): string {
  return ERROR_TEXT[code] ?? `Не удалось выполнить операцию (${code}).`;
}

export function catalogOkText(code: string): string {
  return OK_TEXT[code] ?? 'Сохранено.';
}
