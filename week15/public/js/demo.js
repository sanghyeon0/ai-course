// 처음 켰을 때 빈 화면 대신 둘러볼 수 있는 예시 혜택.
// 기한은 "오늘 기준 며칠 뒤"로 만들어서, 언제 열어도 D-day·임박 순서·알림이 살아 있게 한다.
import { addDays } from './deadline.js';

const SAMPLES = [
  { type: '기프티콘', brand: '스타벅스', content: '카페 아메리카노 T', days: 2 },
  { type: '할인쿠폰', brand: '배달의민족', content: '5,000원 할인', condition: '20,000원 이상 주문 시', days: 5 },
  { type: '이벤트', brand: 'CU', content: '앱 출석 체크 이벤트', days: 9, announceAfter: 7 },
  { type: '할인쿠폰', brand: '올리브영', content: '15% 할인', days: 13 },
  { type: '월간혜택', brand: 'CGV', content: '통신사 멤버십 영화 할인' },
  { type: '기프티콘', brand: 'GS25', content: '바나나맛 우유 240ml', days: 21 },
  { type: '기프티콘', brand: '배스킨라빈스', content: '파인트 아이스크림', days: 39 },
];

export function demoItems(today, makeId) {
  return SAMPLES.map((s) => ({
    id: makeId(),
    demo: true,
    type: s.type,
    brand: s.brand,
    content: s.content,
    condition: s.condition || null,
    deadlineText: null, announceText: null, issuedText: null,
    deadline: s.days === undefined ? null : addDays(today, s.days),
    deadlineSource: 'demo',
    assumedIssueDate: false,
    announce: s.announceAfter ? addDays(today, s.days + s.announceAfter) : null,
    image: null,
    createdAt: today,
    done: false,
    doneAt: null,
    needsReview: false,
  }));
}
