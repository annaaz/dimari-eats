import type { NextConfig } from 'next';
const config: NextConfig = {
  transpilePackages: ['@dimari/domain'],
  allowedDevOrigins: ['192.168.1.*'],
};
export default config;
