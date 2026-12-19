/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: [
    "@wompikit/checkout",
    "@wompikit/core",
    "@wompikit/react",
    "@wompikit/types",
    "@wompikit/webhooks",
  ],
};

export default nextConfig;
