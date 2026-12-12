// 실습 서버의 gemma4 를 호출하는 모듈.
// Ollama 방식(/api/chat)과 OpenAI 호환 방식(/v1/chat/completions)을 모두 지원한다.
import { config } from './config.js';

export class GemmaError extends Error {}

/**
 * gemma4 에 질문을 보내고 답변 문자열을 돌려준다.
 * @param {object} opts
 * @param {string} opts.prompt        질문
 * @param {string|null} opts.imageBase64  이미지(base64, data: 접두어 없이). 없으면 null
 * @param {boolean} opts.json         JSON 으로만 답하게 할지 (Ollama format 옵션)
 * @param {string} opts.imageMime      이미지 형식 (기본 image/jpeg)
 */
export async function chat({ prompt, imageBase64 = null, json = false, imageMime = 'image/jpeg' }) {
  const call = config.apiStyle === 'openai' ? chatOpenAI : chatOllama;
  try {
    return await call({ prompt, imageBase64, json, imageMime });
  } catch (err) {
    if (err instanceof GemmaError) throw err;
    if (err.name === 'TimeoutError') {
      throw new GemmaError(`gemma4 응답이 ${config.timeoutMs / 1000}초 안에 오지 않았습니다.`);
    }
    const code = err.cause?.code || err.cause?.errors?.[0]?.code || err.cause?.message || err.message;
    throw new GemmaError(`실습 서버(${config.gemmaUrl})에 연결하지 못했습니다: ${code}`);
  }
}

async function postJson(url, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(config.timeoutMs),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new GemmaError(`실습 서버 오류 ${res.status}: ${text.slice(0, 200)}`);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new GemmaError(`실습 서버 응답을 읽지 못했습니다: ${text.slice(0, 200)}`);
  }
}

async function chatOllama({ prompt, imageBase64, json }) {
  const message = { role: 'user', content: prompt };
  if (imageBase64) message.images = [imageBase64];
  const body = {
    model: config.model,
    stream: false,
    messages: [message],
    options: { temperature: 0 },
  };
  if (json) body.format = 'json';
  const data = await postJson(`${config.gemmaUrl}/api/chat`, body);
  const content = data?.message?.content;
  if (typeof content !== 'string') throw new GemmaError('Ollama 응답에 message.content 가 없습니다.');
  return content;
}

async function chatOpenAI({ prompt, imageBase64, imageMime }) {
  const content = imageBase64
    ? [
        { type: 'text', text: prompt },
        { type: 'image_url', image_url: { url: `data:${imageMime};base64,${imageBase64}` } },
      ]
    : prompt;
  const body = {
    model: config.model,
    temperature: 0,
    messages: [{ role: 'user', content }],
  };
  const data = await postJson(`${config.gemmaUrl}/v1/chat/completions`, body);
  const text = data?.choices?.[0]?.message?.content;
  if (typeof text !== 'string') throw new GemmaError('응답에 choices[0].message.content 가 없습니다.');
  return text;
}
