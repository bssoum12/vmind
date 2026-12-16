#!/usr/bin/env node
/**
 * Self-hosts quantized onnx-community/whisper-base model assets into public/models/whisper-base/
 * AND copies the exact onnxruntime-web WASM/MJS runtime resolved by @huggingface/transformers into public/ort/.
 *
 * Run before `npm run build` on deployment:
 *   npm run fetch:whisper
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { WHISPER_MODEL } from '../features/voice/whisperConfig.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const MODELS_ROOT_DIR = path.join(ROOT_DIR, 'public', 'models');
const MODEL_DIR = path.join(MODELS_ROOT_DIR, WHISPER_MODEL);
const ORT_DIR = path.join(ROOT_DIR, 'public', 'ort');

const HF_REPO = `onnx-community/${WHISPER_MODEL}`;
const HF_BASE_URL = `https://huggingface.co/${HF_REPO}/resolve/main`;
const FORCE = process.argv.includes('--force');

// Exact files required by @huggingface/transformers 4.x with dtype: 'q8' (_quantized)
const MODEL_FILES = [
  'config.json',
  'generation_config.json',
  'preprocessor_config.json',
  'tokenizer.json',
  'tokenizer_config.json',
  'vocab.json',
  'merges.txt',
  'added_tokens.json',
  'normalizer.json',
  'special_tokens_map.json',
  'onnx/encoder_model_quantized.onnx',
  'onnx/decoder_model_merged_quantized.onnx',
];

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function formatMB(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function downloadFile(relPath) {
  const destPath = path.join(MODEL_DIR, relPath);
  ensureDir(path.dirname(destPath));

  if (!FORCE && fs.existsSync(destPath) && fs.statSync(destPath).size > 0) {
    console.log(`[whisper] cached  ${relPath} (${formatMB(fs.statSync(destPath).size)})`);
    return fs.statSync(destPath).size;
  }

  const url = `${HF_BASE_URL}/${relPath}`;
  console.log(`[whisper] fetch   ${relPath} ...`);
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) {
    throw new Error(`Failed to download ${url}: HTTP ${res.status} ${res.statusText}`);
  }

  const tmpPath = `${destPath}.tmp`;
  const arrayBuf = await res.arrayBuffer();
  const buf = Buffer.from(arrayBuf);
  if (buf.length === 0) {
    throw new Error(`Downloaded empty file for ${relPath}`);
  }
  fs.writeFileSync(tmpPath, buf);
  fs.renameSync(tmpPath, destPath);
  console.log(`[whisper] saved   ${relPath} (${formatMB(buf.length)})`);
  return buf.length;
}

function copyResolvedOrtAssets() {
  const rootReq = createRequire(path.join(ROOT_DIR, 'package.json'));
  const tfEntryPath = rootReq.resolve('@huggingface/transformers');
  // Walk up from dist/transformers.*.js to @huggingface/transformers package root
  let tfPkgDir = path.dirname(tfEntryPath);
  while (tfPkgDir !== path.dirname(tfPkgDir)) {
    if (fs.existsSync(path.join(tfPkgDir, 'package.json'))) break;
    tfPkgDir = path.dirname(tfPkgDir);
  }
  const tfPkg = JSON.parse(fs.readFileSync(path.join(tfPkgDir, 'package.json'), 'utf8'));

  // Resolve onnxruntime-web strictly from @huggingface/transformers' own resolution context
  const tfReq = createRequire(path.join(tfPkgDir, 'package.json'));
  const ortEntryPath = tfReq.resolve('onnxruntime-web');
  let ortPkgDir = path.dirname(ortEntryPath);
  while (ortPkgDir !== path.dirname(ortPkgDir)) {
    if (fs.existsSync(path.join(ortPkgDir, 'package.json'))) break;
    ortPkgDir = path.dirname(ortPkgDir);
  }
  const ortPkg = JSON.parse(fs.readFileSync(path.join(ortPkgDir, 'package.json'), 'utf8'));
  const ortDistDir = path.join(ortPkgDir, 'dist');

  if (!fs.existsSync(ortDistDir)) {
    throw new Error(`onnxruntime-web dist folder not found at ${ortDistDir}`);
  }

  // Only copy the exact asyncify WASM/MJS pair loaded by whisper.worker.ts
  const ORT_REQUIRED_FILES = [
    'ort-wasm-simd-threaded.asyncify.mjs',
    'ort-wasm-simd-threaded.asyncify.wasm',
  ];

  ensureDir(ORT_DIR);

  // Remove any stale/unused ORT variants left over from earlier fetches
  for (const existing of fs.readdirSync(ORT_DIR)) {
    if (!ORT_REQUIRED_FILES.includes(existing)) {
      fs.rmSync(path.join(ORT_DIR, existing), { force: true });
    }
  }

  let totalOrtBytes = 0;
  for (const file of ORT_REQUIRED_FILES) {
    const src = path.join(ortDistDir, file);
    if (!fs.existsSync(src)) {
      throw new Error(`Required ORT runtime file missing from ${ortDistDir}: ${file}`);
    }
    const dst = path.join(ORT_DIR, file);
    fs.copyFileSync(src, dst);
    totalOrtBytes += fs.statSync(dst).size;
  }

  console.log(
    `[ort]     copied  ${ORT_REQUIRED_FILES.length} runtime files (${formatMB(totalOrtBytes)}) from onnxruntime-web@${ortPkg.version} (resolved by @huggingface/transformers@${tfPkg.version}) -> public/ort/`
  );
}

async function main() {
  console.log(`Preparing local Whisper assets (${HF_REPO}, quantized q8)...`);
  ensureDir(MODELS_ROOT_DIR);
  // Keep only the active WHISPER_MODEL directory inside public/models/
  for (const entry of fs.readdirSync(MODELS_ROOT_DIR)) {
    if (entry !== WHISPER_MODEL) {
      fs.rmSync(path.join(MODELS_ROOT_DIR, entry), { recursive: true, force: true });
    }
  }
  ensureDir(MODEL_DIR);

  let totalModelBytes = 0;
  for (const relPath of MODEL_FILES) {
    totalModelBytes += await downloadFile(relPath);
  }

  copyResolvedOrtAssets();
  console.log(`Done! Model total: ${formatMB(totalModelBytes)} in public/models/${WHISPER_MODEL}/`);
}

main().catch((err) => {
  console.error('[fetch-whisper-model] Error:', err?.message || err);
  process.exit(1);
});
