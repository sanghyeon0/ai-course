// 모바일 화면. 등록 → gemma4 분석 → 기한 계산 → 폰에 저장 → 임박 순 목록.
// 4단계: 등록·목록·검색·크게 보기·사용 완료 / 5단계: 수정(F8), 직접 추가, 월간 혜택(F7)
import {
  computeDeadline, computeAnnounce, groupItems, urgency, ddayLabel, todayISO, applyMonthly, monthKey,
} from './js/deadline.js';
import { normalizeBrand, brandMatches } from './js/brands.js';
import { shrinkImage } from './js/image.js';
import { sameImage, sameBenefit } from './js/duplicate.js';
import { demoItems } from './js/demo.js';
import * as store from './js/store.js';

const $ = (sel) => document.querySelector(sel);
const state = { items: [], filter: '전체', query: '', current: null, editing: null };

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
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));
const clean = (s) => (s && String(s).trim()) || null;

// ---------- 목록 ----------
function card(item) {
  const level = urgency(item.days);
  const metaParts = [];
  if (item.type === '월간혜택') metaParts.push(`매달 반복 · 이번 달 ${fmtDate(item.deadline).slice(5)}까지`);
  else if (item.deadline) metaParts.push(`${item.type === '이벤트' ? '응모 마감' : '기한'} ${fmtDate(item.deadline)}`);
  if (item.announce) metaParts.push(`발표 ${fmtDate(item.announce)}`);
  if (item.condition) metaParts.push(item.condition);
  return el('li', { class: 'card', onclick: () => openDetail(item.id), 'data-id': item.id },
    item.image ? el('img', { src: item.image, alt: '' }) : el('div', { class: 'thumb-empty' }, typeLabel(item.type).slice(0, 2)),
    el('div', { class: 'main' },
      el('div', {},
        el('span', { class: 'brand' }, item.brand || '브랜드 모름'),
        el('span', { class: `type ${item.type}` }, typeLabel(item.type)),
        item.needsReview && el('span', { class: 'review' }, '확인 필요'),
        item.demo && el('span', { class: 'demo-tag' }, '예시')
      ),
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
  const all = state.items.map((i) => applyMonthly(i, today));
  const groups = groupItems(all.filter(visible), today);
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
  $('#demo-bar').hidden = !state.items.some((i) => i.demo);

  // 7일 안에 끝나는 혜택 알림 (검색·필터와 상관없이 전체 기준)
  const soon = groupItems(all, today).active.filter((i) => i.days !== null && i.days <= 7);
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
    id: newId(),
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
    // 기한을 못 읽었으면 사용자가 확인하도록 표시
    needsReview: !deadline.iso,
  };
}

// 분석에 실패한 스크린샷: 버리지 않고 "확인 필요"로 저장해 두고 직접 입력하게 한다
function draftItem(image, reason) {
  return {
    id: newId(), type: '기프티콘', brand: null, content: null, condition: null,
    deadlineText: null, announceText: null, issuedText: null,
    deadline: null, deadlineSource: null, assumedIssueDate: false, announce: null,
    image, createdAt: todayISO(), done: false, doneAt: null,
    needsReview: true, reviewReason: reason,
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
  let review = 0;
  const skipped = [];
  const failed = [];
  let dup = 0;
  for (const [i, file] of list.entries()) {
    progress.textContent = `분석 중 ${i + 1} / ${list.length} ... gemma4 가 스크린샷을 읽고 있어요`;
    let image;
    try {
      image = await shrinkImage(file);
    } catch (err) {
      failed.push(`${file.name}: ${err.message}`);
      continue;
    }
    const existing = await store.getAll();
    if (sameImage(existing, image)) { // 같은 사진은 gemma4 에 보내지도 않는다
      dup++;
      continue;
    }
    try {
      const data = await analyze(image);
      if (data.type === '해당없음') {
        skipped.push(file.name);
        continue;
      }
      const item = buildItem(data, image);
      if (sameBenefit(existing, item)) {
        dup++;
        continue;
      }
      if (item.needsReview) review++;
      await store.put(item);
      added++;
    } catch (err) {
      await store.put(draftItem(image, err.message));
      review++;
      added++;
    }
    await reload();
  }
  progress.hidden = true;
  const parts = [`${added}개 등록`];
  if (review) parts.push(`${review}개는 확인 필요`);
  if (dup) parts.push(`이미 등록된 혜택 ${dup}개 건너뜀`);
  if (skipped.length) parts.push(`혜택이 아닌 사진 ${skipped.length}개 건너뜀`);
  if (failed.length) parts.push(`${failed.length}개 실패`);
  toast(parts.join(' · '), review || failed.length ? 5000 : 2500);
  if (failed.length) console.warn(failed);
  await reload();
}

// ---------- 상세 (원본 크게 보기, 사용 완료, 수정, 삭제) ----------
function openDetail(id) {
  const raw = state.items.find((x) => x.id === id);
  if (!raw) return;
  const item = applyMonthly(raw, todayISO());
  state.current = raw;
  $('#detail-img').src = item.image || '';
  $('#detail-img').hidden = !item.image;
  const deadlineRow = item.type === '월간혜택'
    ? ['기한', `매달 말일 (이번 달 ${fmtDate(item.deadline)})`]
    : [item.type === '이벤트' ? '응모 마감' : '기한', item.deadline ? fmtDate(item.deadline) : '기한 없음'];
  const rows = [
    ['종류', typeLabel(item.type)],
    ['내용', item.content],
    deadlineRow,
    ['발표일', item.announce && fmtDate(item.announce)],
    ['조건', item.condition],
    ['읽은 문구', item.deadlineText],
  ].filter(([, v]) => v);
  $('#detail-info').replaceChildren(
    ...[
      el('div', { class: 'brand' }, item.brand || '브랜드 모름'),
      el('dl', {}, rows.map(([k, v]) => [el('dt', {}, k), el('dd', {}, v)])),
      item.assumedIssueDate && el('p', { class: 'note' }, '발급일이 보이지 않아 등록한 날을 발급일로 보고 계산했어요. 다르면 수정해 주세요.'),
      item.needsReview && el('p', { class: 'note' }, item.reviewReason
        ? `자동으로 읽지 못했어요. 수정을 눌러 직접 입력해 주세요. (${item.reviewReason})`
        : '기한을 읽지 못했어요. 수정을 눌러 확인해 주세요.'),
    ].filter(Boolean)
  );
  $('#btn-done').textContent = item.type === '월간혜택'
    ? (item.done ? '이번 달 사용 취소' : '이번 달 사용함')
    : item.done ? '사용 안 함으로' : item.type === '이벤트' ? '응모 완료' : '사용 완료';
  $('#detail').showModal();
}

async function toggleDone() {
  const item = state.current;
  if (!item) return;
  let next;
  if (item.type === '월간혜택') {
    const thisMonth = monthKey(todayISO());
    const used = item.usedMonth === thisMonth;
    next = { ...item, usedMonth: used ? null : thisMonth, doneAt: used ? null : new Date().toISOString() };
  } else {
    next = { ...item, done: !item.done, doneAt: item.done ? null : new Date().toISOString() };
  }
  await store.put(next);
  $('#detail').close();
  toast(applyMonthly(next, todayISO()).done ? '완료로 옮겼어요' : '사용 가능으로 되돌렸어요');
  await reload();
}

// 실수로 지우지 않게, 2초 안에 한 번 더 누르면 삭제한다 (브라우저 확인창 대신)
function confirmDelete() {
  const btn = $('#btn-delete');
  if (btn.dataset.armed === '1') return true;
  btn.dataset.armed = '1';
  btn.textContent = '한 번 더 누르면 삭제';
  setTimeout(() => { btn.dataset.armed = ''; btn.textContent = '삭제'; }, 2000);
  return false;
}

async function deleteItem() {
  const item = state.current;
  if (!item || !confirmDelete()) return;
  await store.remove(item.id);
  $('#detail').close();
  toast('삭제했어요');
  await reload();
}

// ---------- 수정 / 직접 추가 (F8) ----------
function syncEditorFields() {
  const form = $('#edit-form');
  const type = form.type.value;
  form.querySelector('[data-for="deadline"]').hidden = type === '월간혜택';
  form.querySelector('[data-for="announce"]').hidden = type !== '이벤트';
  form.querySelector('[data-for="monthly"]').hidden = type !== '월간혜택';
  $('#deadline-label').textContent = type === '이벤트' ? '응모 마감일' : '기한';
}

function openEditor(item = null) {
  state.editing = item;
  const form = $('#edit-form');
  form.reset();
  $('#edit-title').textContent = item ? '혜택 수정' : '혜택 직접 추가';
  form.type.value = item?.type || '기프티콘';
  form.brand.value = item?.brand || '';
  form.content.value = item?.content || '';
  form.condition.value = item?.condition || '';
  form.deadline.value = item?.deadline || '';
  form.announce.value = item?.announce || '';
  syncEditorFields();
  if ($('#detail').open) $('#detail').close();
  $('#editor').returnValue = ''; // 뒤로가기/ESC 로 닫으면 저장하지 않도록 초기화
  $('#editor').showModal();
}

async function saveEditor() {
  const form = $('#edit-form');
  const base = state.editing || draftItem(null, null);
  const type = form.type.value;
  const deadlineInput = form.deadline.value || null;
  const next = {
    ...base,
    type,
    brand: normalizeBrand(clean(form.brand.value)),
    content: clean(form.content.value),
    condition: clean(form.condition.value),
    announce: type === '이벤트' ? form.announce.value || null : null,
    needsReview: false,
    reviewReason: null,
  };
  if (type !== '월간혜택' && deadlineInput !== base.deadline) {
    next.deadline = deadlineInput;
    next.deadlineSource = 'manual';
    next.assumedIssueDate = false;
  }
  const file = form.image.files?.[0];
  if (file) next.image = await shrinkImage(file);
  await store.put(next);
  toast(state.editing ? '수정했어요' : '추가했어요');
  state.editing = null;
  await reload();
}

// ---------- 시작 ----------
async function checkServer() {
  const s = $('#server-status');
  try {
    const r = await fetch('/api/health').then((x) => x.json());
    s.textContent = r.ok ? (r.mock ? '모의 모드' : 'gemma4 연결됨') : 'gemma4 연결 안 됨';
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

// 처음 켰을 때 예시 데이터로 둘러보기 / 지우기 (내가 등록한 혜택은 건드리지 않는다)
async function loadDemo() {
  for (const item of demoItems(todayISO(), newId)) await store.put(item);
  try { localStorage.setItem('demoShown', '1'); } catch { /* 저장 못 해도 동작에는 문제 없음 */ }
  await reload();
}
$('#btn-demo').addEventListener('click', async () => {
  await loadDemo();
  toast('예시 혜택 7개를 넣었어요');
});
$('#btn-demo-clear').addEventListener('click', async () => {
  for (const item of state.items.filter((i) => i.demo)) await store.remove(item.id);
  toast('예시를 지웠어요');
  await reload();
});
$('#btn-edit').addEventListener('click', () => openEditor(state.current));
$('#btn-delete').addEventListener('click', deleteItem);
$('#btn-close').addEventListener('click', () => $('#detail').close());
$('#btn-add').addEventListener('click', () => openEditor(null));
$('#edit-form').type.addEventListener('change', syncEditorFields);
$('#editor').addEventListener('close', async () => {
  if ($('#editor').returnValue === 'save') await saveEditor();
  else state.editing = null;
});

if (!(await store.isPersistent())) toast('이 브라우저에서는 저장이 안 돼서, 창을 닫으면 목록이 사라져요.', 5000);
await reload();
// 맨 처음 켰을 때만 예시를 자동으로 보여 준다. 한 번 지우면 다시 생기지 않는다.
let demoShown = false;
try { demoShown = localStorage.getItem('demoShown') === '1'; } catch { /* 무시 */ }
if (!state.items.length && !demoShown) await loadDemo();
checkServer();

// 테스트에서 쓸 수 있게 노출
window.__app = { state, reload, handleFiles };
