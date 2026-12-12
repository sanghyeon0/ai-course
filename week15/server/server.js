// 모바일 웹 서버: public/ 화면을 보여 주고, 화면의 요청을 gemma4 로 전달한다.
// 외부 패키지 없이 Node 기본 모듈만 사용한다.
import http from 'node:http';
import os from 'node:os';
import { readFile } from 'node:fs/promises';
import { join, normalize, extname } from 'node:path';
import { config } from './config.js';
import { chat, GemmaError } from './gemma.js';
import { extractFromImage, mockExtract } from './extract.js';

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

const MAX_BODY = 10 * 1024 * 1024; // 10MB

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(Object.assign(new Error('too large'), { status: 413 }));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

// 2단계: 스크린샷 한 장을 받아 gemma4 로 정보를 뽑는다. 이미지는 저장하지 않는다.
async function handleExtract(req, res) {
  let body;
  try {
    body = JSON.parse(await readBody(req));
  } catch (err) {
    if (err.status === 413) return sendJson(res, 413, { ok: false, error: '이미지가 너무 큽니다 (10MB 이하).' });
    return sendJson(res, 400, { ok: false, error: '요청 형식이 올바르지 않습니다.' });
  }
  const raw = typeof body?.image === 'string' ? body.image : '';
  const imageMime = raw.match(/^data:(image\/[\w+.-]+);base64,/)?.[1] || 'image/jpeg';
  const image = raw.replace(/^data:image\/[\w+.-]+;base64,/, '');
  if (!image) return sendJson(res, 400, { ok: false, error: '이미지가 없습니다.' });

  if (config.mock) return sendJson(res, 200, { ok: true, ...mockExtract() });
  try {
    const result = await extractFromImage(image, { imageMime });
    sendJson(res, 200, { ok: true, data: result.data, attempts: result.attempts });
  } catch (err) {
    const status = err instanceof GemmaError ? 502 : 422;
    sendJson(res, status, { ok: false, error: err.message });
  }
}

const routes = {
  'GET /api/health': handleHealth,
  'POST /api/extract': handleExtract,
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
