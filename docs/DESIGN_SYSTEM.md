# DESIGN_SYSTEM.md — Avto05.ru

Светлая тема, фирменные цвета вытянуты из логотипа: красный, серебро/металлик, чёрный.

## Принципы

- **Светлый фон.** Основной — белый и off-white. Тёмные блоки — только акценты (CTA, header при необходимости).
- **Энергичный красный — только для действий и акцентов.** Не более 10% площади экрана.
- **Серебряный градиент — premium-маркер.** Для бейджей «Проверенный продавец», «Премиум», «ТОП».
- **Чёрный — типографика и иконки.** Не использовать как фон больших блоков (только хедер опционально).
- **Воздух.** Большие отступы, читабельность — приоритет.

## Цветовая палитра

### Brand

```
brand.red.50   #FFF1F2
brand.red.100  #FFE0E3
brand.red.200  #FFC2C8
brand.red.400  #F36571
brand.red.500  #E11D2B   ← основной (близко к красному в логотипе)
brand.red.600  #C8121F
brand.red.700  #A30D18
brand.red.900  #4F0710

brand.silver.50  #F7F8FA
brand.silver.100 #EDEFF3
brand.silver.200 #DCE0E7
brand.silver.300 #C0C5CC   ← металлик
brand.silver.400 #9AA1AB
brand.silver.500 #6E7683
brand.silver.gradient: linear-gradient(135deg, #EDEFF3 0%, #C0C5CC 50%, #8E96A2 100%)

brand.black.900 #0A0A0A
brand.black.800 #1A1A1A
```

### Neutrals (slate-based)

```
neutral.0    #FFFFFF
neutral.50   #F8FAFC
neutral.100  #F1F5F9
neutral.200  #E2E8F0
neutral.300  #CBD5E1
neutral.400  #94A3B8
neutral.500  #64748B
neutral.600  #475569
neutral.700  #334155
neutral.800  #1E293B
neutral.900  #0F172A
```

### Semantic

Шкалы 50–900 + `DEFAULT` (одиночное значение, на нём работают `text-danger`, `bg-success/10`):

```
             DEFAULT  50       100      200      300      400      500      600      700      800      900
success      #10B981  #ECFDF5  #D1FAE5  #A7F3D0  #6EE7B7  #34D399  #10B981  #059669  #047857  #065F46  #064E3B   (Tailwind emerald)
warning      #F59E0B  #FFFBEB  #FEF3C7  #FDE68A  #FCD34D  #FBBF24  #F59E0B  #D97706  #B45309  #92400E  #78350F   (Tailwind amber)
danger       #DC2626  #FEF2F2  #FEE2E2  #FECACA  #FCA5A5  #F87171  #EF4444  #DC2626  #B91C1C  #991B1B  #7F1D1D   (Tailwind red)
info         #3B82F6  #EFF6FF  #DBEAFE  #BFDBFE  #93C5FD  #60A5FA  #3B82F6  #2563EB  #1D4ED8  #1E40AF  #1E3A8A   (Tailwind blue)
```

`danger` ≠ `brand.red`: бренд-красный — CTA и акценты, `danger` — ошибки и деструктивные действия. Не объединять.

Дефолтные палитры Tailwind с пресетом не генерируются. Вместо них:

| Было                    | Стало                                                  |
| ----------------------- | ------------------------------------------------------ |
| emerald / green         | `success-*`                                            |
| amber / yellow / orange | `warning-*`                                            |
| red / rose              | `danger-*` (ошибки) или `brand-red-*` (акцент, ссылка) |
| sky / blue / indigo     | `info-*`                                               |
| slate / gray            | `neutral-*` (те же hex)                                |
| shadcn `primary`        | `brand-red-500` (текст — `brand-red-600`)              |

Контраст: текст на тонированном фоне (`bg-*-50/100`) — шаги 700/800; текст на белом — не светлее 600 для
`danger`/`info` и 700 для `success`/`warning` (у `warning-600` на белом только 3.2:1).

### Применение

- `bg`: `neutral.0` (карточки), `neutral.50` (страница)
- `text.primary`: `neutral.900`
- `text.secondary`: `neutral.500`
- `text.muted`: `neutral.400`
- `border`: `neutral.200`
- `cta.bg`: `brand.red.500`, hover `brand.red.600`, active `brand.red.700`
- `link`: `brand.red.600`
- `header.bg`: `neutral.0` (light) | альт. `brand.black.900` для люксовых разделов

## Типографика

- **Заголовки:** Inter (Variable), fallback `system-ui`. Альтернатива — Manrope.
- **Body:** тот же Inter.
- **Numerics (цены, пробег):** Inter с табличными цифрами `font-feature-settings: "tnum"`.
- **Моноширинный (VIN, госномер):** JetBrains Mono.

Шкала (rem, base 16):

```
text-xs   12 / 16
text-sm   14 / 20
text-base 16 / 24
text-lg   18 / 28
text-xl   20 / 28
text-2xl  24 / 32
text-3xl  30 / 36   — H2
text-4xl  36 / 40   — H1 (desktop)
text-5xl  48 / 52   — Hero
```

Веса: 400 (regular), 500 (medium — кнопки, бейджи), 600 (semibold — заголовки карточек), 700 (bold — H1/H2, цена).

## Радиусы и тени

```
radius.sm  6px     — input, бейджи
radius.md  10px    — кнопки, чипы
radius.lg  14px    — карточки
radius.xl  20px    — большие карточки, модалки
radius.full 9999px — аватары, пилюли

shadow.xs  0 1px 2px rgba(15,23,42,0.04)
shadow.sm  0 2px 4px rgba(15,23,42,0.06), 0 1px 2px rgba(15,23,42,0.04)
shadow.md  0 6px 16px rgba(15,23,42,0.08)
shadow.lg  0 12px 32px rgba(15,23,42,0.10)
shadow.red 0 8px 24px rgba(225,29,43,0.25)   — CTA hover
```

`DEFAULT` у радиусов и теней нет: голые `rounded` / `shadow` CSS не дают — указывайте шаг (`rounded-sm`,
`shadow-sm`). `rounded-2xl`, `shadow-xl` и прочие дефолтные шаги Tailwind тоже не генерируются.

## Spacing

4px-grid: `0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96`.

Дополнительные шаги (только эти, остальная дефолтная шкала Tailwind не генерируется):

```
0.5  2px    — вертикальный отступ бейджей/пилюль, микро-сдвиги (hover:-translate-y-0.5)
1.5  6px    — горизонтальный отступ пилюль, gap иконка+текст, точки-индикаторы
2.5  10px   — отступы чипов и компактных кнопок
9    36px   — высота компактных контролов (инпуты админки, круглые icon-кнопки)
72   288px  — ширина колонки фильтров/сайдбара, max-h выпадающих списков
```

Размер вне шкалы — ближайший токен (иконки 14px → `h-4 w-4`, по шкале иконок), дробь (`w-2/5`) или
новый токен через `[contract-change]`. Arbitrary values запрещены.

## Брейкпоинты

```
sm  640
md  768
lg  1024
xl  1280
2xl 1440   ← max-width контента (1280) + поля
```

Mobile-first, дизайн обязан быть рабочим от 360px.

## Компонентная библиотека

База — `shadcn/ui`. Кастомизируем токены через CSS-переменные. Свои компоненты:

- `<Button variant="primary | secondary | ghost | danger | silver" size="sm | md | lg">` — primary = красный, silver = металлик-градиент.
- `<ListingCard>` — карточка объявления (фото, цена, заголовок, метаданные, бейджи).
- `<PriceTag>` — большая цена с табличными цифрами + индикатор «ниже рынка».
- `<Badge variant="top | premium | verified | new | dealer">` — premium с silver-gradient, top с red, verified с зелёным чек-маркером.
- `<PhotoGallery>` — свайпы, fullscreen, zoom, мобильные жесты.
- `<FilterSidebar>` / `<FilterBottomSheet>` (мобайл).
- `<SearchBar>` с автокомплитом марок/моделей.
- `<Stepper>` — мастер размещения.
- `<EmptyState>`, `<Skeleton>`, `<Toast>`.

Storybook обязателен для каждого компонента.

## Иконки

- **Lucide** — основной набор.
- Специфические (марки авто, типы кузова, КПП) — кастомный SVG-спрайт в `packages/icons`.
- Размеры: 16, 20, 24 px. Толщина обводки 1.75.

## Анимации

Framer Motion. Длительности:

- micro: 120ms (hover, focus)
- small: 200ms (modal open, tab switch)
- medium: 320ms (page transition)
- large: 500ms (hero, onboarding)

Easing: `cubic-bezier(0.22, 1, 0.36, 1)` (ease-out-quart) для появлений, стандартный `ease-in-out` для тогглов.

Без анимаций > 500ms на критичных flow. `prefers-reduced-motion` уважаем.

## Доступность

- WCAG 2.1 AA минимум.
- Контраст текста ≥ 4.5:1, крупного — ≥ 3:1.
- Фокус-стиль: 2px outline `brand.red.500` + offset 2px, не убирать.
- Все интерактивные элементы — клавиатурно-достижимы.
- Лейблы у всех инпутов (visible или `aria-label`).
- Skeleton + `aria-busy` при загрузке.

## Тон коммуникации

- Прямой, дружелюбный, без официоза.
- «Вы», не «ты», в системных сообщениях.
- Короткие заголовки, действия глаголом («Разместить объявление», не «Размещение»).
- Эмодзи — только в маркетинговых блоках, не в UI.

## Логотип

Файл — `packages/ui/assets/logo/`. Версии:

- `logo-full.svg` — полный (как на превью)
- `logo-mark.svg` — только «А» с подчёркиванием (для favicon/мобайл)
- `logo-mono-dark.svg` / `logo-mono-light.svg` — одноцветные для печатных и контрастных контекстов

Минимальный размер полного — 96px по ширине. Защитное поле — высота буквы «А».

## Проверка классов

`pnpm check:tailwind` (шаг CI после lint) — находит классы, которые с реальными конфигами apps/web и
apps/admin не генерируют CSS: дефолтные палитры и шаги Tailwind, значения вне шкалы (`brand-red-300`),
неизвестные варианты.

## Changelog

### 2026-09-28 — семантические шкалы и доп. шаги spacing `[contract-change]`

**Что.** В `packages/config/tailwind-preset.cjs`: `success`/`warning`/`danger`/`info` стали шкалами
50–900 + `DEFAULT` (прежнее значение); spacing — `0.5`, `1.5`, `2.5`, `9`, `72`.

**Почему.** Пресет задаёт colors/spacing/borderRadius/boxShadow/fontSize/fontWeight/screens на верхнем
уровне `theme`, поэтому классы дефолтной шкалы Tailwind **не генерировались вообще**, без ошибки сборки:
~370 использований в ~60 файлах (кнопка `bg-emerald-600 text-white` — белый текст на прозрачном фоне,
бейджи без фона, иконки `h-3.5` в размере 24px по умолчанию, `rounded` без радиуса). Токены добавлены
только для повторяющихся значений с понятным назначением; остальное переведено на существующие токены
(`rounded` → `rounded-sm`, `shadow-xl` → `shadow-lg`, `rounded-2xl` → `rounded-lg`,
`font-normal` → `font-regular`, `h-3.5` → `h-4`).

**Кого затрагивает.** Все треки с UI (apps/web, apps/admin, packages/ui). Существующие `text-danger`,
`bg-success/10` и т.п. работают как прежде.

**Миграция.** Не использовать дефолтные палитры и шаги Tailwind — таблица замен в «Semantic» и
«Spacing»; `pnpm check:tailwind` падает на таких классах.
