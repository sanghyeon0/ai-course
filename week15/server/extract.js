// 2단계: 혜택 스크린샷에서 종류, 브랜드, 기한 문구 등을 뽑는다.
// gemma4 는 "읽기"만 하고, 기한 계산은 프로그램(public/js/deadline.js)이 한다.
import { chat } from './gemma.js';

export const TYPES = ['기프티콘', '할인쿠폰', '이벤트', '해당없음'];

export const PROMPT = `너는 스마트폰 스크린샷을 읽는 도우미다.
이미지가 기프티콘, 할인쿠폰, 이벤트 안내 중 무엇인지 구분하고, 적힌 내용을 아래 JSON 형식으로만 답하라.

{
  "type": "기프티콘 | 할인쿠폰 | 이벤트 | 해당없음 중 하나",
  "brand": "사용할 수 있는 브랜드나 매장 이름 (예: 스타벅스, CU). 모르면 null",
  "content": "상품명 또는 혜택 내용 (예: 아메리카노 T, 음료 1,000원 할인). 모르면 null",
  "deadline_text": "유효기간, 사용기한, 응모 마감에 해당하는 문구를 이미지에 적힌 그대로. 없으면 null",
  "announce_text": "이벤트 당첨자 발표 날짜 문구를 적힌 그대로. 없으면 null",
  "issued_text": "발급일, 구매일, 선물받은 날짜 문구를 적힌 그대로. 없으면 null",
  "condition": "최소 주문금액 같은 사용 조건. 없으면 null"
}

규칙:
- 기한은 계산하거나 바꾸지 말고 이미지에 보이는 글자 그대로 옮긴다. (예: "유효기간 2027.03.15까지", "발급일로부터 93일")
- 바코드 아래 숫자(쿠폰 번호)는 적지 않는다.
- 기프티콘: 상품 교환용 모바일 상품권. 할인쿠폰: 금액이나 비율을 깎아 주는 쿠폰. 이벤트: 응모·참여 안내.
- 위 셋이 아니면 type 을 "해당없음"으로 하고 나머지는 null 로 둔다.
- JSON 외의 설명은 쓰지 않는다.`;

const TYPE_ALIASES = {
  기프티콘: '기프티콘', 모바일상품권: '기프티콘', 상품권: '기프티콘', 교환권: '기프티콘', gifticon: '기프티콘',
  할인쿠폰: '할인쿠폰', 쿠폰: '할인쿠폰', 할인: '할인쿠폰', coupon: '할인쿠폰',
  이벤트: '이벤트', event: '이벤트', 응모: '이벤트',
  해당없음: '해당없음', 없음: '해당없음', 기타: '해당없음', none: '해당없음', null: '해당없음',
};

const FIELDS = ['brand', 'content', 'deadline_text', 'announce_text', 'issued_text', 'condition'];

export class ParseError extends Error {}

// 답변 문자열에서 첫 번째 { ... } 덩어리를 찾는다. (```json 감싸기, 앞뒤 설명 무시)
function findJsonObject(text) {
  const start = text.indexOf('{');
  if (start < 0) return null;
  let depth = 0;
  let inStr = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (ch === '\\') i++;
      else if (ch === '"') inStr = false;
    } else if (ch === '"') inStr = true;
    else if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) return text.slice(start, i + 1);
  }
  return null;
}

function cleanString(v) {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  if (!s || ['null', 'none', '없음', 'n/a', '-'].includes(s.toLowerCase())) return null;
  return s;
}

/** gemma4 답변을 정해진 형식의 객체로 바꾼다. 형식이 맞지 않으면 ParseError. */
export function parseModelOutput(text) {
  const raw = findJsonObject(String(text ?? ''));
  if (!raw) throw new ParseError('답변에서 JSON 을 찾지 못했습니다.');
  let obj;
  try {
    obj = JSON.parse(raw);
  } catch {
    throw new ParseError('답변의 JSON 형식이 올바르지 않습니다.');
  }
  if (typeof obj !== 'object' || Array.isArray(obj)) throw new ParseError('JSON 객체가 아닙니다.');

  const typeKey = String(obj.type ?? 'null').replace(/\s/g, '').toLowerCase();
  const type = TYPE_ALIASES[typeKey];
  if (!type) throw new ParseError(`알 수 없는 종류입니다: ${obj.type}`);

  const out = { type };
  for (const f of FIELDS) out[f] = type === '해당없음' ? null : cleanString(obj[f]);
  return out;
}

/**
 * 이미지 한 장을 분석한다. 형식이 틀리면 한 번 더 요청한다.
 * @returns {{data: object, attempts: number, raw: string}}
 */
export async function extractFromImage(imageBase64, { chatFn = chat, imageMime = 'image/jpeg' } = {}) {
  let lastError;
  let raw = '';
  for (let attempt = 1; attempt <= 2; attempt++) {
    raw = await chatFn({ prompt: PROMPT, imageBase64, json: true, imageMime });
    try {
      return { data: parseModelOutput(raw), attempts: attempt, raw };
    } catch (err) {
      lastError = err;
    }
  }
  const e = new ParseError(`gemma4 답변을 2번 모두 읽지 못했습니다. 직접 입력해 주세요. (${lastError.message})`);
  e.raw = raw;
  throw e;
}

// 모의 모드에서 돌려줄 응답 (실습 서버 없이 화면 확인용)
const MOCK_SAMPLES = [
  { type: '기프티콘', brand: '스타벅스', content: '아메리카노 T', deadline_text: '유효기간 2027.01.15까지', announce_text: null, issued_text: null, condition: null },
  { type: '할인쿠폰', brand: '배달의민족', content: '5,000원 할인', deadline_text: '~26/12/16', announce_text: null, issued_text: null, condition: '20,000원 이상 주문 시' },
  { type: '이벤트', brand: 'CU', content: '앱 출석 체크 이벤트', deadline_text: '응모 기간 12.1 ~ 12.24', announce_text: '당첨자 발표 12.31', issued_text: null, condition: null },
  { type: '기프티콘', brand: 'GS25', content: '바나나우유', deadline_text: '발급일로부터 93일', announce_text: null, issued_text: '발급일 2026.09.20', condition: null },
];
let mockIndex = 0;
export function mockExtract() {
  const data = MOCK_SAMPLES[mockIndex++ % MOCK_SAMPLES.length];
  return { data: { ...data }, attempts: 1, raw: JSON.stringify(data) };
}
