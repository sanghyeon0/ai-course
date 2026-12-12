// 6단계에서 발견: 같은 스크린샷을 다시 고르면 똑같은 혜택이 두 번 등록됐다.
// 등록 전에 이미 있는 항목(사용 완료 포함)과 같은지 확인해 건너뛴다.

const norm = (v) => String(v ?? '').replace(/\s+/g, '').toLowerCase();

/** 같은 사진인지 (축소한 이미지 데이터가 완전히 같으면 같은 파일) */
export function sameImage(items, image) {
  if (!image) return null;
  return items.find((it) => it.image && it.image === image) || null;
}

/** 같은 혜택인지 (종류·브랜드·내용·기한이 모두 같으면 같은 혜택) */
export function sameBenefit(items, cand) {
  if (!cand.brand || !cand.deadline) return null; // 정보가 부족하면 판단하지 않는다
  return items.find((it) =>
    it.type === cand.type &&
    norm(it.brand) === norm(cand.brand) &&
    norm(it.content) === norm(cand.content) &&
    it.deadline === cand.deadline,
  ) || null;
}
