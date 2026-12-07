import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@bigolabs/shared'],
  serverExternalPackages: [
    '@bigolabs/api',
    '@nestjs/core',
    '@nestjs/common',
    '@nestjs/platform-express',
    'exceljs',
    'pdf-lib',
    'jszip',
    'qrcode',
  ],
  outputFileTracingIncludes: {
    '/api/v1/**': ['../api/dist/**/*'],
  },
};

export default nextConfig;
