/**
 * Ищет Tailwind-классы, которые с реальным конфигом apps/web и apps/admin не генерируют CSS.
 *
 * Пресет намеренно задаёт colors/spacing/borderRadius/boxShadow/fontSize/fontWeight/screens на
 * верхнем уровне theme (строгая шкала дизайн-системы), поэтому классы вне шкалы (`bg-emerald-600`,
 * `p-1.5`, `rounded-2xl`) Tailwind выбрасывает молча: сборка зелёная, а у кнопки нет фона.
 *
 * Находка — не любой неизвестный токен, а только похожий на утилиту, иначе i18n-ключи, URL и
 * обычные слова дают шум. Похожий: генерируется с дефолтной темой Tailwind; или корень —
 * динамическая утилита, а значение похоже на ключ шкалы/цвета; или база валидна, а сломан вариант
 * (последнее — только в списке классов: className/cn() или строка с другими валидными классами).
 *
 * Запуск: `pnpm check:tailwind`, exit code 1 при находках.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ts = createRequire(join(ROOT, 'package.json'))('typescript');

const UI_CSS = 'packages/ui/src/styles/globals.css';
const APPS = [
  { name: 'apps/web', css: ['apps/web/src/styles/globals.css', UI_CSS] },
  { name: 'apps/admin', css: ['apps/admin/src/styles/globals.css', UI_CSS] },
];

const NOT_IN_THEME = 'есть только в дефолтной теме Tailwind, шкала пресета её перекрывает';
// group/peer (и именованные group/card) сами CSS не дают — это якоря для group-*/peer-* вариантов.
const MARKER_CLASS = /^(group|peer)(\/[\w-]+)?$/;
const SCALE_VALUE = /^(\d+(\.\d+)?|\d?x[sl]|sm|md|lg|base)$/;
const MAX_TOKEN_LENGTH = 120;
const CLASS_HELPERS = new Set(['cn', 'clsx', 'cx', 'cva', 'twMerge', 'twJoin', 'classNames']);
const CLASS_ATTRIBUTE = /^(className|\w+ClassName)$/;

// Сколько символов снять с краёв литерала и примыкает ли край к ${…}: токен, прилипший к
// подстановке (`bg-${tone}-500`), — обрывок имени, а не класс.
const PIECE_BOUNDS = {
  [ts.SyntaxKind.StringLiteral]: [1, 1, false, false],
  [ts.SyntaxKind.NoSubstitutionTemplateLiteral]: [1, 1, false, false],
  [ts.SyntaxKind.TemplateHead]: [1, 2, false, true],
  [ts.SyntaxKind.TemplateMiddle]: [1, 2, true, true],
  [ts.SyntaxKind.TemplateTail]: [1, 1, true, false],
};

function loadApp({ name, css }) {
  const appDir = join(ROOT, name);
  const appRequire = createRequire(join(appDir, 'package.json'));
  // tailwindcss берём тот же, что у приложения; публичного API «генерирует ли класс CSS» нет,
  // поэтому используются те же внутренние модули, что и в prettier-plugin-tailwindcss.
  const twRequire = createRequire(appRequire.resolve('tailwindcss/package.json'));
  const resolveConfig = twRequire('./resolveConfig.js');
  const { createContext } = twRequire('./lib/lib/setupContextUtils.js');
  const { generateRules } = twRequire('./lib/lib/generateRules.js');
  const postcss = twRequire('postcss');
  const fastGlob = twRequire('fast-glob');

  const real = resolveConfig(appRequire(join(appDir, 'tailwind.config.js')));
  // Эталон — токены проекта поверх дефолтной темы: класс, который генерируется только здесь,
  // выпал из-за того, что ключ пресета на верхнем уровне перекрыл дефолтную шкалу.
  const reference = resolveConfig({
    content: real.content,
    darkMode: real.darkMode,
    plugins: real.plugins,
    theme: { extend: real.theme },
  });

  // Классы из @layer в globals.css — тоже валидные классы; createContext вырезает @layer из
  // root, поэтому каждому контексту нужен свой разбор.
  const cssText = css.map((file) => readFileSync(join(ROOT, file), 'utf8')).join('\n');
  const realContext = createContext(real, [], postcss.parse(cssText));
  const referenceContext = createContext(reference, [], postcss.parse(cssText));

  const generates = (context) => (candidate) => {
    try {
      return generateRules(new Set([candidate]), context).length > 0;
    } catch {
      // Синтаксически битый кандидат Tailwind тоже просто не сгенерирует.
      return false;
    }
  };

  return {
    name,
    files: fastGlob.sync(
      real.content.files.filter((file) => typeof file === 'string'),
      { cwd: appDir, absolute: true },
    ),
    generates: generates(realContext),
    generatesInReference: generates(referenceContext),
    isDynamicRoot: (root) =>
      (realContext.candidateRuleMap.get(root) ?? []).some(([, rule]) => typeof rule === 'function'),
    colorFamilies: new Set(Object.keys(reference.theme.colors)),
  };
}

// Двоеточия и слэши внутри [...] и (...) — часть arbitrary-значения, а не разделители.
function splitTopLevel(token, separator) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < token.length; i += 1) {
    const char = token[i];
    if (char === '[' || char === '(') depth += 1;
    else if (char === ']' || char === ')') depth -= 1;
    else if (char === separator && depth === 0) {
      parts.push(token.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(token.slice(start));
  return parts;
}

// Корень динамической утилиты + значение, похожее на ключ шкалы или цвета: `h-18`, `text-2xs`,
// `bg-brand-red-300`. Внутри списка классов достаточно корня — так ловятся shadcn-токены вроде
// `bg-primary`, которых нет в пресете; одиночные `border-box`/`flex-start` (значения CSS) — нет.
function explainBase(app, base, inClassList) {
  const slashParts = splitTopLevel(base, '/');
  const modifier = slashParts.length > 1 ? slashParts.pop() : null;
  const utility = slashParts.join('/');
  const bare = utility.replace(/^!?-?/, '');
  for (let dash = bare.lastIndexOf('-'); dash > 0; dash = bare.lastIndexOf('-', dash - 1)) {
    const root = bare.slice(0, dash);
    const value = bare.slice(dash + 1);
    if (!app.isDynamicRoot(root)) continue;
    const looksLikeValue = SCALE_VALUE.test(value) || app.colorFamilies.has(value.split('-')[0]);
    if (!looksLikeValue && !inClassList()) continue;
    if (modifier !== null && app.generates(utility)) return `модификатора /${modifier} нет в шкале`;
    return `значения «${value}» нет в теме для ${root}-*`;
  }
  return null;
}

function classify(app, token, inClassList) {
  if (app.generates(token) || MARKER_CLASS.test(token)) return null;
  const variants = splitTopLevel(token, ':');
  const base = variants.pop();
  const baseGenerates = app.generates(base);
  if (app.generatesInReference(token) || (!baseGenerates && app.generatesInReference(base))) {
    return NOT_IN_THEME;
  }
  if (!baseGenerates) return explainBase(app, base, inClassList);
  // `status:active`, `user:block` и прочие ключи тоже выглядят как «вариант:утилита».
  if (!inClassList()) return null;
  const broken = variants.find((variant) => !app.generates(`${variant}:${base}`));
  return broken ? `варианта «${broken}:» нет в конфиге` : 'комбинация вариантов не генерирует CSS';
}

// Ветка `active ? 'bg-primary/10' : …` бывает целиком из несуществующих классов, и правило
// «рядом есть валидный класс» её пропускает. Поэтому литерал, который по месту в коде может быть
// только строкой классов (className, аргумент cn()/cva(), ветка тернарника или операнд ||/?? внутри
// них), считается списком классов сам по себе. Условия (`status === 'x'`), аргументы t() и прочие
// атрибуты сюда не попадают.
function isClassPosition(node, source) {
  let child = node;
  for (let parent = node.parent; parent; child = parent, parent = parent.parent) {
    switch (parent.kind) {
      case ts.SyntaxKind.JsxAttribute:
        return CLASS_ATTRIBUTE.test(parent.name.getText(source));
      case ts.SyntaxKind.CallExpression:
        return parent.expression !== child && CLASS_HELPERS.has(parent.expression.getText(source));
      case ts.SyntaxKind.ConditionalExpression:
        if (parent.condition === child) return false;
        break;
      case ts.SyntaxKind.BinaryExpression: {
        const operator = parent.operatorToken.kind;
        const isValue =
          operator === ts.SyntaxKind.AmpersandAmpersandToken
            ? parent.right === child
            : operator === ts.SyntaxKind.BarBarToken ||
              operator === ts.SyntaxKind.QuestionQuestionToken ||
              operator === ts.SyntaxKind.PlusToken;
        if (!isValue) return false;
        break;
      }
      case ts.SyntaxKind.ParenthesizedExpression:
      case ts.SyntaxKind.JsxExpression:
      case ts.SyntaxKind.TemplateSpan:
      case ts.SyntaxKind.TemplateExpression:
      case ts.SyntaxKind.ArrayLiteralExpression:
      case ts.SyntaxKind.ObjectLiteralExpression:
      case ts.SyntaxKind.PropertyAssignment:
      case ts.SyntaxKind.AsExpression:
        break;
      default:
        return false;
    }
  }
  return false;
}

// Берём только строковые литералы и статические куски шаблонов: комментарии и JSX-текст классами
// не бывают, а сырой срез совпадает с тем, что видит сканер Tailwind.
function readPieces(file, text) {
  const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind);
  const pieces = [];
  const visit = (node) => {
    const bounds = PIECE_BOUNDS[node.kind];
    if (bounds) {
      const [head, tail, openStart, openEnd] = bounds;
      const start = node.getStart(source) + head;
      pieces.push({
        start,
        text: text.slice(start, node.end - tail),
        openStart,
        openEnd,
        classPosition: isClassPosition(node, source),
      });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return { source, pieces };
}

function* tokensOf(piece) {
  for (const match of piece.text.matchAll(/\S+/g)) {
    const end = match.index + match[0].length;
    const partial =
      (piece.openStart && match.index === 0) || (piece.openEnd && end === piece.text.length);
    if (partial || match[0].length > MAX_TOKEN_LENGTH) continue;
    yield { token: match[0], offset: piece.start + match.index };
  }
}

const apps = APPS.map(loadApp);
const appsByFile = new Map();
for (const app of apps) {
  for (const file of app.files) appsByFile.set(file, [...(appsByFile.get(file) ?? []), app]);
}

const findings = [];
for (const file of [...appsByFile.keys()].sort()) {
  const fileApps = appsByFile.get(file);
  const { source, pieces } = readPieces(file, readFileSync(file, 'utf8'));
  for (const piece of pieces) {
    const tokens = [...tokensOf(piece)];
    for (const { token, offset } of tokens) {
      const inClassList = (app) => () =>
        piece.classPosition ||
        tokens.some((other) => other.token !== token && app.generates(other.token));
      const reasons = fileApps.map((app) => classify(app, token, inClassList(app)));
      const reason = reasons.find(Boolean);
      if (!reason) continue;
      const scope = reasons.every(Boolean)
        ? ''
        : ` (только ${fileApps[reasons.findIndex(Boolean)].name})`;
      const { line, character } = source.getLineAndCharacterOfPosition(offset);
      const where = `${relative(ROOT, file).replaceAll('\\', '/')}:${line + 1}:${character + 1}`;
      findings.push(`${where}  ${token}  — ${reason}${scope}`);
    }
  }
}

if (findings.length === 0) {
  console.log(`check-tailwind-classes: ok (${appsByFile.size} файлов)`);
} else {
  console.log(findings.join('\n'));
  console.log(
    `\ncheck-tailwind-classes: ${findings.length} класс(ов) без CSS. Замените на токен из ` +
      'docs/DESIGN_SYSTEM.md или добавьте токен в packages/config/tailwind-preset.cjs ([contract-change]).',
  );
  process.exitCode = 1;
}
