import test from 'node:test';
import assert from 'node:assert/strict';
import { sameImage, sameBenefit } from '../public/js/duplicate.js';

const cu = { type: '이벤트', brand: 'CU', content: '앱 출석 체크 이벤트', deadline: '2026-12-24', image: 'data:AAA', done: false };
const gs = { type: '기프티콘', brand: 'GS25', content: '바나나맛 우유 240ml', deadline: '2027-01-02', image: 'data:BBB', done: true };

test('같은 사진은 중복', () => {
  assert.equal(sameImage([cu, gs], 'data:AAA'), cu);
  assert.equal(sameImage([cu, gs], 'data:CCC'), null);
});

test('사용 완료한 혜택과 같아도 중복 (다시 올려도 살아나지 않게)', () => {
  assert.equal(sameBenefit([cu, gs], { ...gs, image: 'data:other', done: false }), gs);
});

test('띄어쓰기·대소문자만 다르면 같은 혜택', () => {
  assert.equal(sameBenefit([cu], { type: '이벤트', brand: 'cu', content: '앱 출석체크 이벤트', deadline: '2026-12-24' }), cu);
});

test('기한이나 종류가 다르면 다른 혜택', () => {
  assert.equal(sameBenefit([cu], { ...cu, deadline: '2026-12-25' }), null);
  assert.equal(sameBenefit([cu], { ...cu, type: '할인쿠폰' }), null);
});

test('기한을 못 읽은 항목은 판단하지 않음', () => {
  assert.equal(sameBenefit([cu], { ...cu, deadline: null }), null);
});
