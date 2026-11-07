const isProd = process.env.NODE_ENV === 'production';

// Windows без Developer Mode не умеет symlink'и standalone-сборки.
const standalone =
  process.env.NEXT_STANDALONE === '1' ||
  (process.platform !== 'win32' && process.env.NEXT_STANDALONE !== '0');
if (!standalone) {
  console.log('[next.config] standalone отключён на Windows (симлинки требуют Developer Mode или админа). NEXT_STANDALONE=1 — включить принудительно.');
}

function originOf(value, fallback) {
  try {
    return new URL(value ?? fallback).origin;
  } catch {
    return fallback;
  }
}

const apiOrigin = originOf(process.env.NEXT_PUBLIC_API_URL, 'http://localhost:4000/v1');
const siteOrigin = originOf(process.env.NEXT_PUBLIC_SITE_URL, 'http://localhost:3100');

// Админка — noindex-контур: строже CSP, никакого фрейминга и лишних connect-src.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isProd ? '' : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  // Превью объявлений лежат на публичном сайте (MinIO/S3 через web-домен).
  `img-src 'self' data: blob: ${siteOrigin} https: http:`,
  "font-src 'self' data:",
  `connect-src 'self' ${apiOrigin} ${siteOrigin}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: standalone ? 'standalone' : undefined,
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ['@avto05/ui', '@avto05/validators', '@avto05/types'],
  experimental: {
    optimizePackageImports: ['lucide-react', '@avto05/ui'],
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
          { key: 'Content-Security-Policy', value: csp },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
          ...(isProd
            ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }]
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

export default nextConfig;
