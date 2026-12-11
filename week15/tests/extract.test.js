// 2단계 단위 테스트: gemma4 답변을 정해진 형식으로 바꾸는 코드 (실습 서버 없이 실행 가능)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseModelOutput, extractFromImage, ParseError } from '../server/extract.js';

test('깔끔한 JSON 답변', () => {
  const d = parseModelOutput('{"type":"기프티콘","brand":"스타벅스","content":"아메리카노 T","deadline_text":"2027.03.15까지","announce_text":null,"issued_text":null,"condition":null}');
  assert.equal(d.type, '기프티콘');
  assert.equal(d.brand, '스타벅스');
  assert.equal(d.deadline_text, '2027.03.15까지');
  assert.equal(d.condition, null);
});

test('```json 으로 감싸고 앞뒤에 설명이 붙은 답변', () => {
  const d = parseModelOutput('분석 결과입니다.\n```json\n{"type": "이벤트", "brand": "CU", "deadline_text": "응모 기간 12.1 ~ 12.24"}\n```\n참고하세요.');
  assert.equal(d.type, '이벤트');
  assert.equal(d.deadline_text, '응모 기간 12.1 ~ 12.24');
  assert.equal(d.content, null, '빠진 항목은 null');
});

test('종류를 다르게 부른 경우 정해진 이름으로 바꾼다', () => {
  assert.equal(parseModelOutput('{"type":"쿠폰"}').type, '할인쿠폰');
  assert.equal(parseModelOutput('{"type":"모바일 상품권"}').type, '기프티콘');
  assert.equal(parseModelOutput('{"type":"Event"}').type, '이벤트');
  assert.equal(parseModelOutput('{"type":null}').type, '해당없음');
});

test('해당없음이면 나머지 항목은 모두 null', () => {
  const d = parseModelOutput('{"type":"해당없음","brand":"고양이 사진"}');
  assert.equal(d.brand, null);
});

test('빈 문자열, "없음" 같은 값은 null 로 정리', () => {
  const d = parseModelOutput('{"type":"할인쿠폰","brand":"  배달의민족 ","condition":"없음","announce_text":""}');
  assert.equal(d.brand, '배달의민족');
  assert.equal(d.condition, null);
  assert.equal(d.announce_text, null);
});

test('문자열 안의 중괄호도 올바르게 처리', () => {
  const d = parseModelOutput('{"type":"할인쿠폰","content":"{신규} 3,000원 할인"} 끝');
  assert.equal(d.content, '{신규} 3,000원 할인');
});

test('JSON 이 없거나 깨졌거나 종류가 이상하면 ParseError', () => {
  assert.throws(() => parseModelOutput('죄송합니다. 이미지를 읽을 수 없습니다.'), ParseError);
  assert.throws(() => parseModelOutput('{"type": "기프티콘", "brand": }'), ParseError);
  assert.throws(() => parseModelOutput('{"type":"영수증"}'), ParseError);
});

test('첫 답변 형식이 틀리면 한 번 더 요청한다', async () => {
  const answers = ['형식이 틀린 답변', '{"type":"기프티콘","brand":"CU"}'];
  let calls = 0;
  const r = await extractFromImage('AAAA', { chatFn: async () => answers[calls++] });
  assert.equal(calls, 2);
  assert.equal(r.attempts, 2);
  assert.equal(r.data.brand, 'CU');
});

test('두 번 다 틀리면 직접 입력하라는 오류', async () => {
  await assert.rejects(
    extractFromImage('AAAA', { chatFn: async () => '모르겠어요' }),
    (err) => err instanceof ParseError && /직접 입력/.test(err.message)
  );
});
