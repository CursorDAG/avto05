// Renders docs/art/avto05-robot.svg to a 2x PNG via headless Chromium (Playwright).
// Usage: node docs/art/render.cjs [svgPath] [pngPath]
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const root = path.resolve(__dirname, '..', '..');
const svgPath = path.resolve(process.argv[2] || path.join(__dirname, 'avto05-robot.svg'));
const pngPath = path.resolve(process.argv[3] || path.join(__dirname, 'avto05-robot.png'));

function resolvePlaywright() {
  try {
    return require.resolve('playwright');
  } catch {
    const pnpmDir = path.join(root, 'node_modules', '.pnpm');
    const found = fs.existsSync(pnpmDir)
      ? fs.readdirSync(pnpmDir).filter((name) => name.startsWith('playwright@')).sort().reverse()[0]
      : undefined;
    if (!found) throw new Error('playwright is not installed');
    return path.join(pnpmDir, found, 'node_modules', 'playwright');
  }
}

function resolveChromium() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const base = path.join(os.homedir(), 'AppData', 'Local', 'ms-playwright');
  const candidates = fs.existsSync(base)
    ? fs.readdirSync(base).filter((name) => name.startsWith('chromium_headless_shell-')).sort()
    : [];
  for (const dir of candidates.reverse()) {
    for (const exe of ['chrome-headless-shell-win64/chrome-headless-shell.exe', 'chrome-headless-shell-linux64/chrome-headless-shell']) {
      const full = path.join(base, dir, exe);
      if (fs.existsSync(full)) return full;
    }
  }
  return undefined;
}

(async () => {
  const { chromium } = require(resolvePlaywright());
  const browser = await chromium.launch({ executablePath: resolveChromium() });
  const page = await browser.newPage({ viewport: { width: 1200, height: 1400 }, deviceScaleFactor: 2 });
  await page.goto('file:///' + svgPath.split(path.sep).join('/'));
  await page.waitForTimeout(300);
  await page.screenshot({ path: pngPath });
  await browser.close();
  console.log('rendered', pngPath);
})();