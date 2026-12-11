// 모바일 웹 서버: public/ 화면을 보여 주고, 화면의 요청을 gemma4 로 전달한다.
// 외부 패키지 없이 Node 기본 모듈만 사용한다.
import http from 'node:http';
import os from 'node:os';
import { readFile } from 'node:fs/promises';
import { join, normalize, extname } from 'node:path';
import { config } from './config.js';
import { chat, GemmaError } from './gemma.js';

const publicDir = join(config.root, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': MIME['.json'] });
  res.end(JSON.stringify(body));
}

async function serveStatic(req, res) {
  const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const rel = normalize(urlPath === '/' ? '/index.html' : urlPath).replace(/^([/\\])+/, '');
  const file = join(publicDir, rel);
  if (!file.startsWith(publicDir)) return sendJson(res, 403, { ok: false, error: '접근할 수 없는 경로입니다.' });
  try {
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(data);
  } catch {
    sendJson(res, 404, { ok: false, error: '페이지를 찾을 수 없습니다.' });
  }
}

// 1단계: 실습 서버의 gemma4 와 연결되는지 확인한다.
async function handleHealth(req, res) {
  if (config.mock) return sendJson(res, 200, { ok: true, mock: true, model: 'mock' });
  const started = Date.now();
  try {
    const reply = await chat({ prompt: '연결 확인입니다. "네"라고만 답하세요.' });
    sendJson(res, 200, { ok: true, model: config.model, reply: reply.trim(), ms: Date.now() - started });
  } catch (err) {
    sendJson(res, 502, { ok: false, error: err instanceof GemmaError ? err.message : String(err) });
  }
}

const routes = {
  'GET /api/health': handleHealth,
};

export const server = http.createServer(async (req, res) => {
  const key = `${req.method} ${new URL(req.url, 'http://x').pathname}`;
  const handler = routes[key];
  try {
    if (handler) return await handler(req, res);
    if (req.method === 'GET') return await serveStatic(req, res);
    sendJson(res, 404, { ok: false, error: '없는 요청입니다.' });
  } catch (err) {
    console.error(err);
    sendJson(res, 500, { ok: false, error: '서버 내부 오류가 발생했습니다.' });
  }
});

export function addRoute(key, handler) {
  routes[key] = handler;
}

function lanAddresses() {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => i.address);
}

export function start() {
  server.listen(config.port, '0.0.0.0', () => {
    console.log(`서버 실행: http://localhost:${config.port}`);
    for (const ip of lanAddresses()) console.log(`폰에서 접속: http://${ip}:${config.port}  (같은 와이파이)`);
    console.log(config.mock ? '모의 모드: gemma4 대신 정해진 응답을 씁니다.' : `gemma4: ${config.gemmaUrl} (${config.apiStyle}, ${config.model})`);
  });
}

if (process.argv[1] && process.argv[1].endsWith('server.js')) start();
