import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const transformersRequire = createRequire(require.resolve('@huggingface/transformers'));
const ortWebgpuMinJs = transformersRequire.resolve('onnxruntime-web/webgpu');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['framer-motion'],
  webpack: (config, { isServer }) => {
    if (isServer) {
      config.resolve.alias = {
        ...config.resolve.alias,
        '@huggingface/transformers': false,
      };
    } else {
      config.resolve.alias = {
        ...config.resolve.alias,
        sharp$: false,
        'onnxruntime-node$': false,
        // Use the external-WASM UMD build so Next 14's SWC/Terser minifier does
        // not choke on `import.meta` inside `ort.webgpu.bundle.min.mjs`, and
        // runtime WASM loads strictly from `/ort/`.
        'onnxruntime-web/webgpu$': ortWebgpuMinJs,
      };
    }
    return config;
  },
};

export default nextConfig;
