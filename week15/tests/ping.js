// 1단계 테스트: 실습 서버의 gemma4 에 연결되는지, 이미지를 읽을 수 있는지 확인한다.
// 사용법:
//   node tests/ping.js                      텍스트 질문만 보내기
//   node tests/ping.js samples/test.png     이미지도 같이 보내기
// 연결 실패 확인: GEMMA_URL=http://127.0.0.1:9999 node tests/ping.js
import { readFile } from 'node:fs/promises';
import { config } from '../server/config.js';
import { chat } from '../server/gemma.js';

async function timed(label, fn) {
  const t = Date.now();
  try {
    const out = await fn();
    console.log(`[통과] ${label} (${Date.now() - t}ms)\n  응답: ${out.trim().slice(0, 200)}`);
    return true;
  } catch (err) {
    console.log(`[실패] ${label} (${Date.now() - t}ms)\n  오류: ${err.message}`);
    return false;
  }
}

console.log(`대상: ${config.gemmaUrl}  방식: ${config.apiStyle}  모델: ${config.model}\n`);

let ok = await timed('텍스트 응답', () => chat({ prompt: '연결 확인입니다. "네"라고만 답하세요.' }));

const imagePath = process.argv[2];
if (imagePath) {
  let file;
  try {
    file = await readFile(imagePath);
  } catch {
    console.log(`[실패] 이미지 파일을 찾을 수 없습니다: ${imagePath}\n  파일 이름과 위치를 확인하세요.`);
    process.exit(1);
  }
  const b64 = file.toString('base64');
  ok = (await timed('이미지 응답', () =>
    chat({ prompt: '이 이미지에 무엇이 보이는지 한국어 한 문장으로 설명하세요.', imageBase64: b64, imageMime: /\.png$/i.test(imagePath) ? 'image/png' : 'image/jpeg' })
  )) && ok;
}

process.exitCode = ok ? 0 : 1;
