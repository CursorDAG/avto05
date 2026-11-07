import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const isProd = process.env.NODE_ENV === 'production';

function originOf(value, fallback) {
  try {
    return new URL(value ?? fallback).origin;
  } catch {
    return fallback;
  }
}

const apiOrigin = originOf(process.env.NEXT_PUBLIC_API_URL, 'http://localhost:4000');
const wsOrigin = originOf(process.env.NEXT_PUBLIC_WS_URL, 'ws://localhost:4000');
const posthogOrigin = 'https://eu.posthog.com';

// Standalone-сборка копирует node_modules симлинками: на Windows без Developer
// Mode это EPERM, и прод-сборка падает. Поэтому по умолчанию standalone только
// на не-Windows (Docker/CI — там он и нужен), а на Windows его можно включить
// явно: NEXT_STANDALONE=1. Отключить где угодно — NEXT_STANDALONE=0.
const isWindows = process.platform === 'win32';
const standaloneFlag = process.env.NEXT_STANDALONE;
const standalone =
  standaloneFlag === '1' ? true : standaloneFlag === '0' ? false : !isWindows;
if (standaloneFlag === undefined && isWindows) {
  console.info(
    '[next.config] standalone отключён на Windows (симлинки требуют Developer Mode или админа). NEXT_STANDALONE=1 — включить принудительно.',
  );
}

// CSP без nonce (Next 15 + inline bootstrap): 'unsafe-inline' для скриптов/стилей,
// 'unsafe-eval' — только в dev (react-refresh). Запрещаем object-src и фрейминг
// чужими доменами, ограничиваем connect-src своим API/аналитикой.
const csp = [
  "default-src 'self'",
  // api-maps.yandex.ru — библиотека JavaScript API 2.1 (выбор точки на карте в
  // форме подачи; публичная карточка объявления использует iframe без ключа).
  `script-src 'self' 'unsafe-inline'${isProd ? '' : " 'unsafe-eval'"} ${posthogOrigin} https://api-maps.yandex.ru https://yastatic.net https://*.maps.yandex.net`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https: http:",
  "font-src 'self' data:",
  `connect-src 'self' ${apiOrigin} ${wsOrigin} ${posthogOrigin} https://api-maps.yandex.ru https://yastatic.net https://*.maps.yandex.net https://*.yandex.net`,
  // Карта в блоке «где находится» — iframe yandex.ru/map-widget (бесплатно,
  // без API-ключа).
  "frame-src 'self' https://yandex.ru",
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Standalone нужен для Docker-образа (infra). См. вычисление standalone выше.
  output: standalone ? 'standalone' : undefined,
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ['@avto05/ui', '@avto05/validators', '@avto05/types'],
  experimental: {
    optimizePackageImports: ['lucide-react', '@tabler/icons-react', '@avto05/ui'],
  },
  images: {
    // Без AVIF: iOS-браузеры старых версий декодируют его нестабильно
    // (логотип в шапке на части айфонов не показывался). WebP поддержан всеми.
    formats: ['image/webp'],
    remotePatterns: [
      { protocol: 'https', hostname: 'avto05.ru' },
      { protocol: 'https', hostname: '**.avto05.ru' },
      // Dev-MinIO отдаёт картинки и на localhost, и на 127.0.0.1 (Windows
      // резолвит localhost в ::1, поэтому часть ссылок идёт по IP).
      { protocol: 'http', hostname: 'localhost' },
      { protocol: 'http', hostname: '127.0.0.1' },
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'https', hostname: 'logo.clearbit.com' },
    ],
  },
  // S3_PUBLIC_BASE_URL = https://avto05.ru/media. MinIO слушает только
  // внутреннюю сеть compose, поэтому отдаём бакет через Next-rewrite, а не
  // публикуем порт 9000 наружу.
  async rewrites() {
    const mediaBase =
      process.env.MEDIA_INTERNAL_URL?.replace(/\/$/, '') ??
      'http://localhost:9000/avto05-media';
    return [{ source: '/media/:path*', destination: `${mediaBase}/:path*` }];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Content-Security-Policy', value: csp },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self), payment=(), usb=()' },
          ...(isProd
            ? [
                {
                  key: 'Strict-Transport-Security',
                  value: 'max-age=31536000; includeSubDomains',
                },
              ]
            : []),
        ],
      },
    ];
  },
  webpack(config) {
    config.resolve.extensionAlias = {
      ...(config.resolve.extensionAlias ?? {}),
      '.js': ['.ts', '.tsx', '.js'],
      '.mjs': ['.mts', '.mjs'],
      '.cjs': ['.cts', '.cjs'],
    };
    return config;
  },
};

export default withNextIntl(nextConfig);
