// 3단계 단위 테스트: 기한 계산 (gemma4 없이 기한 문구를 직접 넣어 확인)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  findDates, computeDeadline, computeAnnounce, dday, urgency, ddayLabel, groupItems, makeISO, addMonths,
} from '../public/js/deadline.js';

const REF = '2026-12-11'; // 기준일(오늘)을 고정해서 테스트한다

const deadlineOf = (deadline_text, issued_text = null, ref = REF, registered = ref) =>
  computeDeadline({ deadline_text, issued_text }, ref, registered).iso;

test('여러 가지 날짜 표기를 같은 날짜로 바꾼다', () => {
  assert.equal(deadlineOf('유효기간 2027.03.15까지'), '2027-03-15');
  assert.equal(deadlineOf('2027-3-15'), '2027-03-15');
  assert.equal(deadlineOf('2027/03/15 23:59'), '2027-03-15');
  assert.equal(deadlineOf('2026년 12월 31일까지'), '2026-12-31');
  assert.equal(deadlineOf('~26/12/31'), '2026-12-31');
  assert.equal(deadlineOf('사용기한 : 27.01.05'), '2027-01-05');
});

test('기간(A ~ B)이면 끝나는 날짜를 기한으로 한다', () => {
  assert.equal(deadlineOf('2026.12.01 ~ 2027.03.15'), '2027-03-15');
  assert.equal(deadlineOf('2026.12.01 ~ 12.24'), '2026-12-24', '뒤 날짜에 연도가 없으면 앞 날짜 연도를 쓴다');
  assert.equal(deadlineOf('2026.12.20 ~ 1.10'), '2027-01-10', '월이 작아지면 다음 해');
});

test('연도가 없으면 오늘 기준으로 연도를 정한다', () => {
  assert.equal(deadlineOf('응모 기간 12.1 ~ 12.24'), '2026-12-24');
  assert.equal(deadlineOf('12월 31일까지'), '2026-12-31');
  assert.equal(deadlineOf('1/10까지'), '2027-01-10', '12월에 본 1월 날짜는 내년');
  assert.equal(deadlineOf('11.30까지'), '2026-11-30', '조금 지난 날짜는 올해(이미 만료)');
});

test('발급일로부터 N일 / N개월 / N년', () => {
  assert.equal(deadlineOf('발급일로부터 93일', '발급일 2026.09.20'), '2026-12-22');
  assert.equal(deadlineOf('구매일부터 6개월', '구매일 2026.08.31'), '2027-02-28', '없는 날짜는 그 달 말일');
  assert.equal(deadlineOf('선물받은 날부터 1년', '2026.03.01'), '2027-03-01');
  assert.equal(deadlineOf('30일 이내 사용', '2026.12.01'), '2026-12-31');
});

test('발급일 문구가 없으면 등록한 날을 발급일로 보고 표시해 둔다', () => {
  const r = computeDeadline({ deadline_text: '발급일로부터 93일', issued_text: null }, REF, '2026-12-01');
  assert.equal(r.iso, '2027-03-04');
  assert.equal(r.source, 'duration');
  assert.equal(r.assumedIssueDate, true);
});

test('기한 문구가 없거나 날짜가 아니면 null', () => {
  assert.equal(deadlineOf(null), null);
  assert.equal(deadlineOf('기한 없음'), null);
  assert.equal(deadlineOf('2027.02.30까지'), null, '없는 날짜(2월 30일)는 무시');
  assert.equal(makeISO(2028, 2, 29), '2028-02-29', '윤년 2월 29일은 있음');
  assert.equal(makeISO(2027, 2, 29), null);
});

test('이벤트 발표일', () => {
  assert.equal(computeAnnounce('당첨자 발표 12.31', REF), '2026-12-31');
  assert.equal(computeAnnounce('발표: 2027년 1월 8일', REF), '2027-01-08');
  assert.equal(computeAnnounce(null, REF), null);
});

test('D-day 계산과 상태', () => {
  assert.equal(dday('2026-12-11', REF), 0);
  assert.equal(dday('2026-12-14', REF), 3);
  assert.equal(dday('2026-12-10', REF), -1);
  assert.equal(dday('2027-01-01', REF), 21, '연도가 넘어가도 정확히 계산');
  assert.equal(dday(null, REF), null);

  assert.equal(urgency(-1), 'expired');
  assert.equal(urgency(0), 'urgent');
  assert.equal(urgency(3), 'urgent');
  assert.equal(urgency(4), 'soon');
  assert.equal(urgency(7), 'soon');
  assert.equal(urgency(8), 'normal');
  assert.equal(urgency(null), 'none');

  assert.equal(ddayLabel(0), 'D-DAY');
  assert.equal(ddayLabel(5), 'D-5');
  assert.equal(ddayLabel(-2), '만료');
  assert.equal(ddayLabel(null), '기한 없음');
});

test('월 계산은 말일을 넘지 않는다', () => {
  assert.equal(addMonths('2027-01-31', 1), '2027-02-28');
  assert.equal(addMonths('2026-12-15', 1), '2027-01-15');
});

test('목록 정렬: 사용 가능(임박 순, 기한 없음은 뒤) / 만료 / 사용 완료', () => {
  const items = [
    { id: 'a', brand: '스타벅스', deadline: '2027-01-15' },
    { id: 'b', brand: 'CU', deadline: '2026-12-13' },
    { id: 'c', brand: 'GS25', deadline: null },
    { id: 'd', brand: '이디야', deadline: '2026-12-01' },
    { id: 'e', brand: '배달의민족', deadline: '2026-12-11' },
    { id: 'f', brand: '버거킹', deadline: '2026-12-20', done: true, doneAt: '2026-12-10T10:00' },
    { id: 'g', brand: '맥도날드', deadline: '2026-11-20' },
  ];
  const g = groupItems(items, REF);
  assert.deepEqual(g.active.map((x) => x.id), ['e', 'b', 'a', 'c']);
  assert.deepEqual(g.expired.map((x) => x.id), ['d', 'g'], '최근에 만료된 것부터');
  assert.deepEqual(g.done.map((x) => x.id), ['f']);
  assert.equal(g.active[0].days, 0);
});

test('findDates 는 나온 순서대로 모든 날짜를 돌려준다', () => {
  const ds = findDates('발급 2026.09.20 / 사용기한 2026.12.22', REF).map((d) => d.iso);
  assert.deepEqual(ds, ['2026-09-20', '2026-12-22']);
});

// ---------- 5단계: 월간 혜택 ----------
import { monthEnd, applyMonthly } from '../public/js/deadline.js';

test('월말 계산', () => {
  assert.equal(monthEnd('2026-12-11'), '2026-12-31');
  assert.equal(monthEnd('2027-02-03'), '2027-02-28');
  assert.equal(monthEnd('2028-02-03'), '2028-02-29');
});

test('월간 혜택: 기한은 이번 달 말일, 이번 달에 썼을 때만 완료', () => {
  const item = { id: 'm', type: '월간혜택', brand: 'CGV', usedMonth: null };
  const dec = applyMonthly(item, '2026-12-11');
  assert.equal(dec.deadline, '2026-12-31');
  assert.equal(dec.done, false);

  const used = applyMonthly({ ...item, usedMonth: '2026-12', doneAt: '2026-12-05T10:00' }, '2026-12-11');
  assert.equal(used.done, true);

  const nextMonth = applyMonthly({ ...item, usedMonth: '2026-12', doneAt: '2026-12-05T10:00' }, '2027-01-02');
  assert.equal(nextMonth.done, false, '달이 바뀌면 다시 사용 가능');
  assert.equal(nextMonth.deadline, '2027-01-31');
});

test('월간 혜택: 월말 7일 전부터 임박으로 보인다', () => {
  const ref = '2026-12-24';
  const g = groupItems([applyMonthly({ id: 'm', type: '월간혜택', brand: 'SKT' }, ref)], ref);
  assert.equal(g.active[0].days, 7);
  assert.equal(urgency(g.active[0].days), 'soon');
});

test('월간 혜택이 아닌 항목은 그대로', () => {
  const item = { id: 'a', type: '기프티콘', deadline: '2027-01-01' };
  assert.equal(applyMonthly(item, '2026-12-11'), item);
});
