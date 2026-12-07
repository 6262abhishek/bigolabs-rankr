import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@bigolabs/shared'],
  serverExternalPackages: [
    '@bigolabs/api',
    '@nestjs/core',
    '@nestjs/common',
    '@nestjs/platform-express',
    'exceljs',
    'pdfkit',
    'jszip',
    'qrcode',
  ],
  outputFileTracingIncludes: {
    '/api/v1/**': [
      '../api/dist/**/*',
      '../../node_modules/pdfkit/**/*',
      '../../node_modules/fontkit/**/*',
    ],
  },
};

export default nextConfig;
