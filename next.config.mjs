/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ['@huggingface/transformers', 'onnxruntime-node', 'sharp'],
  outputFileTracingExcludes: {
    '/**': [
      '**/node_modules/@huggingface/transformers/**',
      '**/node_modules/onnxruntime-node/**',
      '**/node_modules/onnxruntime-web/**',
      '**/node_modules/onnxruntime-common/**',
      '**/node_modules/@img/**',
      '**/node_modules/sharp/**',
      '**/crates/**',
    ],
  },
  turbopack: {
    resolveAlias: {
      'onnxruntime-node': './packages/noop/index.js',
      sharp: './packages/noop/index.js',
    },
  },
  webpack: (config) => {
    config.resolve.alias = {
      ...config.resolve.alias,
      'onnxruntime-node': false,
      sharp: false,
    };
    return config;
  },
};

export default nextConfig;
