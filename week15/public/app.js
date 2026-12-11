// 4단계: 모바일 화면. 등록 → gemma4 분석 → 기한 계산 → 폰에 저장 → 임박 순 목록.
import { computeDeadline, computeAnnounce, groupItems, urgency, ddayLabel, todayISO } from './js/deadline.js';
import { normalizeBrand, brandMatches } from './js/brands.js';
import { shrinkImage } from './js/image.js';
import * as store from './js/store.js';

const $ = (sel) => document.querySelector(sel);
const state = { items: [], filter: '전체', query: '', current: null };

// ---------- 화면 요소 만들기 (gemma4 가 읽은 글자는 textContent 로만 넣는다) ----------
function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v);
  }
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
}

function toast(message, ms = 2500) {
  const t = $('#toast');
  t.textContent = message;
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.hidden = true; }, ms);
}

const fmtDate = (iso) => (iso ? iso.replaceAll('-', '.') : '');
const typeLabel = (t) => ({ 할인쿠폰: '쿠폰', 월간혜택: '월간 혜택' }[t] || t);

// ---------- 목록 ----------
function card(item) {
  const level = urgency(item.days);
  const metaParts = [];
  if (item.deadline) metaParts.push(`${item.type === '이벤트' ? '응모 마감' : '기한'} ${fmtDate(item.deadline)}`);
  if (item.announce) metaParts.push(`발표 ${fmtDate(item.announce)}`);
  if (item.condition) metaParts.push(item.condition);
  return el('li', { class: 'card', onclick: () => openDetail(item.id), 'data-id': item.id },
    el('img', { src: item.image || '', alt: '' }),
    el('div', { class: 'main' },
      el('div', {}, el('span', { class: 'brand' }, item.brand || '브랜드 모름'), el('span', { class: `type ${item.type}` }, typeLabel(item.type))),
      el('div', { class: 'content' }, item.content || ''),
      el('div', { class: 'meta' }, metaParts.join(' · '))
    ),
    el('span', { class: `dday ${level}` }, item.done ? '완료' : ddayLabel(item.days))
  );
}

function visible(item) {
  if (state.filter !== '전체' && item.type !== state.filter) return false;
  return brandMatches(state.query, item.brand);
}

function render() {
  const today = todayISO();
  const groups = groupItems(state.items.filter(visible), today);
  const fill = (id, list) => $(id).replaceChildren(...list.map(card));
  fill('#list-active', groups.active);
  fill('#list-expired', groups.expired);
  fill('#list-done', groups.done);
  $('#count-active').textContent = groups.active.length ? `${groups.active.length}개` : '';
  $('#count-expired').textContent = `${groups.expired.length}개`;
  $('#count-done').textContent = `${groups.done.length}개`;
  $('#sec-expired').hidden = groups.expired.length === 0;
  $('#sec-done').hidden = groups.done.length === 0;
  $('#empty').hidden = state.items.length > 0;

  // 7일 안에 끝나는 혜택 알림 (검색·필터와 상관없이 전체 기준)
  const soon = groupItems(state.items, today).active.filter((i) => i.days !== null && i.days <= 7);
  const alert = $('#alert');
  alert.hidden = soon.length === 0;
  if (soon.length) {
    const first = soon[0];
    alert.textContent = `7일 안에 끝나는 혜택이 ${soon.length}개 있어요. 가장 급한 것: ${first.brand || ''} ${first.content || ''} (${ddayLabel(first.days)})`;
  }
}

async function reload() {
  state.items = await store.getAll();
  render();
}

// ---------- 등록 ----------
function buildItem(data, image) {
  const today = todayISO();
  const deadline = computeDeadline(data, today, today);
  return {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()),
    type: data.type,
    brand: normalizeBrand(data.brand),
    content: data.content,
    condition: data.condition,
    deadlineText: data.deadline_text,
    announceText: data.announce_text,
    issuedText: data.issued_text,
    deadline: deadline.iso,
    deadlineSource: deadline.source,
    assumedIssueDate: deadline.assumedIssueDate,
    announce: data.type === '이벤트' ? computeAnnounce(data.announce_text, today) : null,
    image,
    createdAt: today,
    done: false,
    doneAt: null,
  };
}

async function analyze(image) {
  const res = await fetch('/api/extract', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image }),
  });
  const body = await res.json().catch(() => ({ ok: false, error: '서버 응답을 읽지 못했습니다.' }));
  if (!body.ok) throw new Error(body.error || '분석에 실패했습니다.');
  return body.data;
}

async function handleFiles(files) {
  const list = [...files];
  if (!list.length) return;
  const progress = $('#progress');
  progress.hidden = false;
  let added = 0;
  const skipped = [];
  const failed = [];
  for (const [i, file] of list.entries()) {
    progress.textContent = `분석 중 ${i + 1} / ${list.length} ... gemma4 가 스크린샷을 읽고 있어요`;
    try {
      const image = await shrinkImage(file);
      const data = await analyze(image);
      if (data.type === '해당없음') {
        skipped.push(file.name);
        continue;
      }
      await store.put(buildItem(data, image));
      added++;
      await reload();
    } catch (err) {
      failed.push(`${file.name}: ${err.message}`);
    }
  }
  progress.hidden = true;
  const parts = [`${added}개 등록`];
  if (skipped.length) parts.push(`혜택이 아닌 사진 ${skipped.length}개 건너뜀`);
  if (failed.length) parts.push(`${failed.length}개 실패`);
  toast(parts.join(' · '), failed.length ? 5000 : 2500);
  if (failed.length) console.warn(failed);
  await reload();
}

// ---------- 상세 (원본 크게 보기, 사용 완료, 삭제) ----------
function openDetail(id) {
  const item = state.items.find((x) => x.id === id);
  if (!item) return;
  state.current = item;
  $('#detail-img').src = item.image || '';
  const rows = [
    ['종류', typeLabel(item.type)],
    ['내용', item.content],
    [item.type === '이벤트' ? '응모 마감' : '기한', item.deadline ? fmtDate(item.deadline) : '기한 없음'],
    ['발표일', item.announce && fmtDate(item.announce)],
    ['조건', item.condition],
    ['읽은 문구', item.deadlineText],
  ].filter(([, v]) => v);
  $('#detail-info').replaceChildren(
    ...[
      el('div', { class: 'brand' }, item.brand || '브랜드 모름'),
      el('dl', {}, rows.map(([k, v]) => [el('dt', {}, k), el('dd', {}, v)])),
      item.assumedIssueDate && el('p', { class: 'note' }, '발급일이 보이지 않아 등록한 날을 발급일로 보고 계산했어요.'),
    ].filter(Boolean)
  );
  $('#btn-done').textContent = item.done ? '사용 안 함으로' : item.type === '이벤트' ? '응모 완료' : '사용 완료';
  $('#detail').showModal();
}

async function toggleDone() {
  const item = state.current;
  if (!item) return;
  const next = { ...item, done: !item.done, doneAt: item.done ? null : new Date().toISOString() };
  delete next.days;
  await store.put(next);
  $('#detail').close();
  toast(next.done ? '완료로 옮겼어요' : '사용 가능으로 되돌렸어요');
  await reload();
}

async function deleteItem() {
  const item = state.current;
  if (!item) return;
  await store.remove(item.id);
  $('#detail').close();
  toast('삭제했어요');
  await reload();
}

// ---------- 시작 ----------
async function checkServer() {
  const s = $('#server-status');
  try {
    const r = await fetch('/api/health').then((x) => x.json());
    s.textContent = r.ok ? (r.mock ? '모의 모드' : `gemma4 연결됨`) : 'gemma4 연결 안 됨';
    s.className = `server-status ${r.ok ? 'ok' : 'bad'}`;
    if (!r.ok) s.title = r.error;
  } catch {
    s.textContent = '서버 연결 안 됨';
    s.className = 'server-status bad';
  }
}

$('#file-input').addEventListener('change', async (e) => {
  await handleFiles(e.target.files);
  e.target.value = '';
});
$('#search').addEventListener('input', (e) => { state.query = e.target.value; render(); });
$('#filters').addEventListener('click', (e) => {
  const btn = e.target.closest('.chip');
  if (!btn) return;
  state.filter = btn.dataset.type;
  document.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === btn));
  render();
});
$('#btn-done').addEventListener('click', toggleDone);
$('#btn-delete').addEventListener('click', deleteItem);
$('#btn-close').addEventListener('click', () => $('#detail').close());

if (!(await store.isPersistent())) toast('이 브라우저에서는 저장이 안 돼서, 창을 닫으면 목록이 사라져요.', 5000);
await reload();
checkServer();

// 테스트에서 쓸 수 있게 노출
window.__app = { state, reload, handleFiles };
