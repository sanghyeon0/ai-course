// 설정 읽기: week15/.env 파일(있으면) → 환경 변수 → 기본값 순서로 정한다.
// 외부 패키지 없이 동작하도록 .env 를 직접 읽는다.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function loadDotEnv() {
  const file = join(root, '.env');
  if (!existsSync(file)) return {};
  const out = {};
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return out;
}

const fileEnv = loadDotEnv();
const get = (key, fallback) => process.env[key] ?? fileEnv[key] ?? fallback;

export const config = {
  root,
  gemmaUrl: get('GEMMA_URL', 'https://krchoi.com/gemma4').replace(/\/+$/, ''),
  model: get('GEMMA_MODEL', 'gemma4'),
  apiStyle: get('API_STYLE', 'openai').toLowerCase(),
  apiKey: get('GEMMA_API_KEY', ''),
  port: Number(get('PORT', 3000)),
  timeoutMs: Number(get('TIMEOUT_MS', 120000)),
  // --mock 으로 실행하면 gemma4 없이 정해진 응답으로 화면을 확인할 수 있다.
  mock: process.argv.includes('--mock') || get('MOCK', '0') === '1',
};
