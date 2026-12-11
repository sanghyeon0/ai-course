// 브랜드 이름 정리: "스벅", "STARBUCKS", "스타벅스 코리아"를 모두 "스타벅스"로 묶어 검색할 수 있게 한다.

const ALIASES = {
  스타벅스: ['스타벅스', '스벅', 'starbucks', '스타벅스코리아'],
  투썸플레이스: ['투썸플레이스', '투썸', 'twosomeplace', 'atwosomeplace'],
  이디야커피: ['이디야커피', '이디야', 'ediya', 'ediyacoffee'],
  메가MGC커피: ['메가mgc커피', '메가커피', '메가', 'megacoffee', 'mgc'],
  컴포즈커피: ['컴포즈커피', '컴포즈', 'composecoffee'],
  빽다방: ['빽다방', 'paikdabang'],
  CU: ['cu', '씨유'],
  GS25: ['gs25', '지에스25', 'gs편의점'],
  세븐일레븐: ['세븐일레븐', '7-eleven', '7eleven', 'seveneleven'],
  이마트24: ['이마트24', 'emart24'],
  배스킨라빈스: ['배스킨라빈스', '베라', 'baskinrobbins', 'br'],
  던킨: ['던킨', '던킨도너츠', 'dunkin'],
  파리바게뜨: ['파리바게뜨', '파바', 'parisbaguette'],
  뚜레쥬르: ['뚜레쥬르', 'touslesjours'],
  맥도날드: ['맥도날드', '맥날', 'mcdonalds', "mcdonald's"],
  버거킹: ['버거킹', 'burgerking'],
  롯데리아: ['롯데리아', 'lotteria'],
  맘스터치: ['맘스터치', 'momstouch'],
  BBQ: ['bbq', '비비큐'],
  교촌치킨: ['교촌치킨', '교촌'],
  배달의민족: ['배달의민족', '배민', 'baemin'],
  요기요: ['요기요', 'yogiyo'],
  쿠팡이츠: ['쿠팡이츠', 'coupangeats'],
  올리브영: ['올리브영', 'oliveyoung'],
  다이소: ['다이소', 'daiso'],
  CGV: ['cgv'],
  메가박스: ['메가박스', 'megabox'],
  롯데시네마: ['롯데시네마', 'lottecinema'],
};

/** 비교용 키: 소문자, 공백·기호 제거 */
export function brandKey(name) {
  return String(name ?? '').toLowerCase().replace(/[\s·.,()\-_'’&]/g, '');
}

const LOOKUP = new Map();
for (const [canonical, names] of Object.entries(ALIASES)) {
  for (const n of names) LOOKUP.set(brandKey(n), canonical);
}

/** 알려진 브랜드면 대표 이름으로, 아니면 입력 그대로(앞뒤 공백 제거) */
export function normalizeBrand(name) {
  if (!name) return null;
  const key = brandKey(name);
  if (LOOKUP.has(key)) return LOOKUP.get(key);
  // "스타벅스 강남점", "CU 편의점"처럼 앞부분이 브랜드인 경우: 가장 길게 맞는 이름을 고른다
  // (예: "메가박스 강남"은 "메가"가 아니라 "메가박스"). 영문 별명 뒤에 영문이 이어지면 다른 단어로 본다.
  let best = null;
  for (const [alias, canonical] of LOOKUP) {
    if (alias.length < 2 || !key.startsWith(alias)) continue;
    const next = key[alias.length] ?? '';
    if (/[a-z]$/.test(alias) && /[a-z]/.test(next)) continue;
    if (!best || alias.length > best.alias.length) best = { alias, canonical };
  }
  return best ? best.canonical : String(name).trim();
}

/** 검색어가 이 브랜드에 해당하는지 ("스벅"으로 검색해도 스타벅스가 나온다) */
export function brandMatches(query, brand) {
  const q = brandKey(query);
  if (!q) return true;
  const b = brandKey(brand);
  if (b.includes(q)) return true;
  const canonicalOfQuery = LOOKUP.get(q);
  return Boolean(canonicalOfQuery && brandKey(canonicalOfQuery) === b);
}
