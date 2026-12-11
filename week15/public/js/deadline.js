// 3단계: 기한 계산 로직. 브라우저(화면)와 Node(테스트)에서 같은 코드를 쓴다.
// 날짜는 모두 'YYYY-MM-DD' 문자열로 다루고, 계산은 UTC 기준 날짜 수로 해서 시간대 문제를 피한다.

const DAY = 86400000;

/** 'YYYY-MM-DD' → 1970-01-01부터의 날짜 수 */
export function toDayNumber(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / DAY;
}

export function fromDayNumber(n) {
  return new Date(n * DAY).toISOString().slice(0, 10);
}

/** 실제로 있는 날짜면 'YYYY-MM-DD', 아니면 null (예: 2월 30일) */
export function makeISO(y, m, d) {
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

export function addDays(iso, n) {
  return fromDayNumber(toDayNumber(iso) + n);
}

export function addMonths(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + n, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  return makeISO(target.getUTCFullYear(), target.getUTCMonth() + 1, Math.min(d, lastDay));
}

/** 이 기기의 오늘 날짜 'YYYY-MM-DD' */
export function todayISO(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

// 연도가 있는 날짜: 2027.03.15 / 2027-3-15 / 2027/03/15 / 2027년 3월 15일
const FULL = /(\d{4})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})\s*일?/g;
// 두 자리 연도: 27.03.15 / ~26/12/31
const SHORT = /(?<!\d)(\d{2})\s*[.\-/]\s*(\d{1,2})\s*[.\-/]\s*(\d{1,2})(?![\d.])/g;
// 연도 없는 날짜: 12.24 / 12/24 / 12월 24일
const MONTH_DAY = /(?<![\d.])(\d{1,2})\s*[./월]\s*(\d{1,2})\s*일?(?![\d.])/g;

/**
 * 문구에서 날짜를 모두 찾아 나온 순서대로 돌려준다.
 * 연도가 없으면 앞에 나온 날짜의 연도를 쓰고, 그것도 없으면 기준일(ref) 근처의 연도로 정한다.
 */
export function findDates(text, ref) {
  if (!text) return [];
  const found = [];
  let rest = String(text);
  const take = (re, toDate) => {
    rest = rest.replace(re, (match, ...g) => {
      const index = g.at(-2);
      const iso = toDate(g.map(Number));
      if (iso) found.push({ iso, index, hasYear: true });
      return ' '.repeat(match.length); // 찾은 부분은 지워서 다음 규칙과 겹치지 않게 한다
    });
  };
  take(FULL, ([y, m, d]) => makeISO(y, m, d));
  take(SHORT, ([y, m, d]) => makeISO(2000 + y, m, d));

  const monthDays = [];
  rest.replace(MONTH_DAY, (match, m, d, index) => {
    monthDays.push({ m: Number(m), d: Number(d), index });
    return match;
  });
  for (const md of monthDays) {
    const before = [...found, ...monthDays.filter((x) => x.iso)]
      .filter((x) => x.index < md.index && x.iso)
      .sort((a, b) => b.index - a.index)[0];
    let iso = null;
    if (before) {
      const [py, pm] = before.iso.split('-').map(Number);
      iso = makeISO(md.m < pm ? py + 1 : py, md.m, md.d);
    } else if (ref) {
      const refYear = Number(ref.slice(0, 4));
      iso = makeISO(refYear, md.m, md.d);
      // 기준일보다 두 달 넘게 지난 날짜라면 내년으로 본다 (예: 12월에 본 "1.10")
      if (iso && toDayNumber(iso) < toDayNumber(ref) - 60) iso = makeISO(refYear + 1, md.m, md.d);
    }
    if (iso) {
      md.iso = iso;
      found.push({ iso, index: md.index, hasYear: false });
    }
  }
  return found.sort((a, b) => a.index - b.index);
}

/** "발급일로부터 93일", "구매일부터 1년", "30일 이내" 같은 기간 */
export function findDuration(text) {
  if (!text) return null;
  const m = String(text).match(/부터\s*(\d+)\s*(일|개월|달|년)/) || String(text).match(/(\d+)\s*(일)\s*(?:이내|간|동안)/);
  if (!m) return null;
  const n = Number(m[1]);
  if (m[2] === '일') return { days: n };
  if (m[2] === '년') return { months: n * 12 };
  return { months: n };
}

/**
 * 기한(마지막으로 쓸 수 있는 날)을 계산한다.
 * - 문구에 날짜가 있으면 마지막 날짜 (기간 "A ~ B"이면 B)
 * - "발급일로부터 N일"이면 발급일 + N일. 발급일 문구가 없으면 등록한 날(registeredISO)을 발급일로 본다.
 * @returns {{iso: string|null, source: 'date'|'duration'|null, assumedIssueDate: boolean}}
 */
export function computeDeadline({ deadline_text, issued_text } = {}, ref, registeredISO = ref) {
  const dates = findDates(deadline_text, ref);
  if (dates.length) return { iso: dates.at(-1).iso, source: 'date', assumedIssueDate: false };

  const dur = findDuration(deadline_text);
  if (dur) {
    const issued = findDates(issued_text, ref)[0]?.iso;
    const base = issued || registeredISO;
    if (!base) return { iso: null, source: null, assumedIssueDate: false };
    const iso = dur.days !== undefined ? addDays(base, dur.days) : addMonths(base, dur.months);
    return { iso, source: 'duration', assumedIssueDate: !issued };
  }
  return { iso: null, source: null, assumedIssueDate: false };
}

/** 이벤트 발표일: 발표 문구의 첫 번째 날짜 */
export function computeAnnounce(announce_text, ref) {
  return findDates(announce_text, ref)[0]?.iso ?? null;
}

/** 남은 날짜 수 (오늘이 기한이면 0, 지났으면 음수). 기한이 없으면 null */
export function dday(iso, ref) {
  if (!iso) return null;
  return toDayNumber(iso) - toDayNumber(ref);
}

/** 화면 표시용 상태 */
export function urgency(days) {
  if (days === null || days === undefined) return 'none';
  if (days < 0) return 'expired';
  if (days <= 3) return 'urgent'; // 오늘 포함 3일 이내: 빨강
  if (days <= 7) return 'soon'; // 7일 이내: 주황
  return 'normal';
}

/** 'D-3', 'D-DAY', '만료', '기한 없음' */
export function ddayLabel(days) {
  if (days === null || days === undefined) return '기한 없음';
  if (days < 0) return '만료';
  if (days === 0) return 'D-DAY';
  return `D-${days}`;
}

/**
 * 목록을 나눠서 정렬한다.
 * - active: 사용 가능. 기한이 가까운 순, 기한 없는 것은 맨 뒤
 * - expired: 기한이 지난 것. 최근에 만료된 순
 * - done: 사용 완료(이벤트는 응모 완료). 최근 처리 순
 */
export function groupItems(items, ref) {
  const active = [];
  const expired = [];
  const done = [];
  for (const item of items) {
    const days = dday(item.deadline, ref);
    const withDays = { ...item, days };
    if (item.done) done.push(withDays);
    else if (days !== null && days < 0) expired.push(withDays);
    else active.push(withDays);
  }
  const byDays = (a, b) => (a.days ?? Infinity) - (b.days ?? Infinity) || String(a.brand).localeCompare(String(b.brand));
  active.sort(byDays);
  expired.sort((a, b) => b.days - a.days);
  done.sort((a, b) => String(b.doneAt ?? '').localeCompare(String(a.doneAt ?? '')));
  return { active, expired, done };
}

// ---------- 5단계: 통신사·멤버십 월간 혜택 (F7) ----------

/** 'YYYY-MM' */
export function monthKey(ref) {
  return ref.slice(0, 7);
}

/** 그 달의 마지막 날 */
export function monthEnd(ref) {
  const [y, m] = ref.split('-').map(Number);
  return fromDayNumber(Date.UTC(y, m, 0) / DAY);
}

/**
 * 월간 혜택은 매달 다시 생긴다. 기한은 이번 달 말일이고,
 * 이번 달에 썼다고 표시(usedMonth)했을 때만 완료로 본다. 달이 바뀌면 자동으로 다시 "사용 가능"이 된다.
 */
export function applyMonthly(item, ref) {
  if (item.type !== '월간혜택') return item;
  const used = item.usedMonth === monthKey(ref);
  return { ...item, deadline: monthEnd(ref), done: used, doneAt: used ? item.doneAt : null };
}
