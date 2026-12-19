/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // The default corner covers the account menu.
  devIndicators: { position: 'bottom-right' },
  // Lets the end-to-end tests build without touching your own .next folder.
  distDir: process.env.NEXT_DIST_DIR || '.next',
};

module.exports = nextConfig;
