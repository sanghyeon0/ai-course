// 4단계 단위 테스트: 브랜드 이름 정리와 검색
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeBrand, brandMatches } from '../public/js/brands.js';

test('여러 이름을 대표 이름으로 묶는다', () => {
  assert.equal(normalizeBrand('STARBUCKS'), '스타벅스');
  assert.equal(normalizeBrand('스벅'), '스타벅스');
  assert.equal(normalizeBrand('스타벅스 코리아'), '스타벅스');
  assert.equal(normalizeBrand('씨유'), 'CU');
  assert.equal(normalizeBrand('gs25'), 'GS25');
  assert.equal(normalizeBrand('배민'), '배달의민족');
});

test('지점 이름이 붙어도 브랜드를 찾는다', () => {
  assert.equal(normalizeBrand('스타벅스 강남역점'), '스타벅스');
  assert.equal(normalizeBrand('CU 편의점'), 'CU');
});

test('모르는 브랜드는 그대로 둔다', () => {
  assert.equal(normalizeBrand('  동네빵집  '), '동네빵집');
  assert.equal(normalizeBrand(null), null);
});

test('검색: 일부만 쳐도, 별명으로 쳐도 찾는다', () => {
  assert.equal(brandMatches('스타', '스타벅스'), true);
  assert.equal(brandMatches('스벅', '스타벅스'), true);
  assert.equal(brandMatches('starbucks', '스타벅스'), true);
  assert.equal(brandMatches('cu', 'CU'), true);
  assert.equal(brandMatches('스벅', 'CU'), false);
  assert.equal(brandMatches('', 'CU'), true, '검색어가 없으면 모두 보여 준다');
});
