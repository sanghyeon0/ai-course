// 2단계 평가: 실제 스크린샷을 gemma4 로 분석하고 정답표와 비교한다. (실습 서버 필요)
// 사용법:
//   node tests/extract-eval.js samples/private/answers.json
//   node tests/extract-eval.js samples/private/answers.json --out docs/eval-2단계.md
// 정답표 형식은 samples/answers.example.json 참고. 이미지 경로는 정답표 파일 기준 상대 경로.
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { extractFromImage } from '../server/extract.js';
import { config } from '../server/config.js';

const args = process.argv.slice(2);
const answersPath = args.find((a) => !a.startsWith('--'));
const outIdx = args.indexOf('--out');
const outPath = outIdx >= 0 ? args[outIdx + 1] : null;
if (!answersPath) {
  console.log('사용법: node tests/extract-eval.js <정답표.json> [--out 결과.md]');
  process.exit(1);
}

const norm = (s) => String(s ?? '').replace(/\s/g, '').toLowerCase();

// 기한 문구 안에 정답 날짜의 월·일(과 연도)이 들어 있는지 확인한다.
// (3단계에서 기한 계산 로직을 만들면 실제 날짜로 비교하도록 바꾼다)
export function deadlineTextMatches(text, expectedIso) {
  if (!expectedIso) return text === null;
  if (!text) return false;
  const [y, m, d] = expectedIso.split('-').map(Number);
  const nums = (text.match(/\d+/g) || []).map(Number);
  const hasMonthDay = nums.some((n, i) => n === m && nums[i + 1] === d);
  const yearOk = !nums.some((n) => n > 31) || nums.includes(y) || nums.includes(y % 100);
  return hasMonthDay && yearOk;
}

const answers = JSON.parse(await readFile(answersPath, 'utf8'));
const baseDir = dirname(answersPath);
console.log(`대상: ${config.gemmaUrl} (${config.model})  이미지 ${answers.length}장\n`);

const rows = [];
for (const a of answers) {
  const started = Date.now();
  const row = { file: a.file, expect: a, ms: 0 };
  try {
    const b64 = (await readFile(join(baseDir, a.file))).toString('base64');
    const r = await extractFromImage(b64);
    row.got = r.data;
    row.attempts = r.attempts;
    row.typeOk = r.data.type === a.type;
    row.brandOk = a.type === '해당없음' ? true : norm(r.data.brand).includes(norm(a.brand)) || norm(a.brand).includes(norm(r.data.brand) || '\u0000');
    row.deadlineOk = a.type === '해당없음' ? true : deadlineTextMatches(r.data.deadline_text, a.deadline);
  } catch (err) {
    row.error = err.message;
    row.typeOk = row.brandOk = row.deadlineOk = false;
  }
  row.ms = Date.now() - started;
  rows.push(row);
  const mark = (b) => (b ? 'O' : 'X');
  console.log(`${a.file}: 종류 ${mark(row.typeOk)} 브랜드 ${mark(row.brandOk)} 기한 ${mark(row.deadlineOk)} (${row.ms}ms)${row.error ? ' 오류: ' + row.error : ''}`);
}

const benefit = rows.filter((r) => r.expect.type !== '해당없음');
const none = rows.filter((r) => r.expect.type === '해당없음');
const count = (list, key) => list.filter((r) => r[key]).length;
const parseFail = rows.filter((r) => r.error).length;
const avgMs = Math.round(rows.reduce((s, r) => s + r.ms, 0) / Math.max(rows.length, 1));

const summary = [
  `| 항목 | 결과 |`,
  `| --- | --- |`,
  `| 혜택 이미지 종류 일치 | ${count(benefit, 'typeOk')} / ${benefit.length} |`,
  `| 혜택 이미지 기한 문구 일치 | ${count(benefit, 'deadlineOk')} / ${benefit.length} |`,
  `| 혜택 이미지 브랜드 일치 | ${count(benefit, 'brandOk')} / ${benefit.length} |`,
  `| 해당 없는 사진 걸러냄 | ${count(none, 'typeOk')} / ${none.length} |`,
  `| 형식 오류(2번 모두 실패) | ${parseFail} |`,
  `| 재요청으로 성공한 수 | ${rows.filter((r) => r.attempts === 2).length} |`,
  `| 평균 응답 시간 | ${avgMs}ms |`,
].join('\n');

const detail = [
  `| 파일 | 정답 종류 | 응답 종류 | 응답 브랜드 | 응답 기한 문구 | 종류 | 브랜드 | 기한 |`,
  `| --- | --- | --- | --- | --- | --- | --- | --- |`,
  ...rows.map((r) =>
    `| ${r.file} | ${r.expect.type} | ${r.got?.type ?? '오류'} | ${r.got?.brand ?? ''} | ${r.got?.deadline_text ?? r.error ?? ''} | ${r.typeOk ? 'O' : 'X'} | ${r.brandOk ? 'O' : 'X'} | ${r.deadlineOk ? 'O' : 'X'} |`
  ),
].join('\n');

const report = `## 추출 평가 결과 (${new Date().toISOString().slice(0, 10)}, ${config.model})\n\n${summary}\n\n${detail}\n`;
console.log('\n' + summary);
if (outPath) {
  await writeFile(outPath, report, 'utf8');
  console.log(`\n결과를 ${outPath} 에 저장했습니다. test-report.md 에 옮겨 적으세요.`);
}
