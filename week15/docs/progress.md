# 진행 기록

기획서(`../README.md`)의 개발 단계를 순서대로 진행하면서, 단계마다 한 일과 확인 방법을 기록한다.
테스트 결과는 `test-report.md`에 따로 적는다.

## 실행 방법

Node.js 18 이상만 있으면 된다. 외부 패키지는 쓰지 않는다.

```bash
cd week15
cp .env.example .env      # 실습 서버 주소, 모델 이름을 적는다 (Windows: copy .env.example .env)
npm start                  # 서버 실행. 화면에 나온 "폰에서 접속" 주소를 폰 브라우저로 연다
npm run mock               # 실습 서버 없이 정해진 응답으로 화면만 확인
npm test                   # 단위 테스트
```

---

## 1단계: 서버 연결

**목표:** 실습 서버의 gemma4에 텍스트와 이미지를 보내 답을 받는다. 연결에 실패하면 이유를 알려 준다.

**한 일**
- `server/config.js`: `.env` → 환경 변수 → 기본값 순서로 설정을 읽는다. 실습 서버 방식에 따라 `API_STYLE`을 `ollama` 또는 `openai`로 바꿀 수 있다.
- `server/gemma.js`: gemma4 호출 모듈. 이미지는 base64로 함께 보낸다. 연결 실패, 시간 초과, 서버 오류를 한국어 메시지로 바꾼다.
- `server/server.js`: 모바일 웹 서버. `public/` 화면을 보여 주고, `/api/health`로 gemma4 연결을 확인한다. 실행하면 폰에서 접속할 주소를 출력한다.
- `tests/ping.js`: 1단계 테스트 스크립트.

**테스트 방법**
1. `node tests/ping.js samples/아무이미지.png` → 텍스트와 이미지 응답이 모두 "[통과]"인지 확인
2. 서버 주소를 일부러 틀리게 해서 실행 → "[실패]"와 함께 연결 실패 이유가 나오는지 확인
   - macOS/Linux: `GEMMA_URL=http://127.0.0.1:9999 node tests/ping.js`
   - Windows PowerShell: `$env:GEMMA_URL="http://127.0.0.1:9999"; node tests/ping.js`
3. `npm start` 후 브라우저에서 접속 → "연결됨: 모델 이름"이 보이는지 확인

**다음 단계로 가는 조건:** 실습 서버에서 텍스트·이미지 응답이 모두 오고, 실패 시 오류 메시지가 나온다.

---

## 2단계: 종류 구분과 정보 추출

**목표:** 스크린샷 한 장에서 종류(기프티콘/할인쿠폰/이벤트/해당없음), 브랜드, 혜택 내용, 기한 문구, 사용 조건을 JSON으로 받는다.

**한 일**
- `server/extract.js`
  - 프롬프트: 기한은 계산하지 말고 이미지에 적힌 글자 그대로 옮기게 했다. 바코드 아래 쿠폰 번호는 적지 않게 했다.
  - `parseModelOutput`: gemma4 답변에서 JSON을 찾아 정해진 형식으로 정리한다. ```json 감싸기나 앞뒤 설명이 붙어도 읽고, "쿠폰"처럼 다르게 부른 종류는 정해진 이름으로 바꾼다.
  - `extractFromImage`: 답변 형식이 틀리면 한 번 더 요청하고, 그래도 안 되면 "직접 입력해 주세요" 오류를 낸다.
- `server/server.js`: `POST /api/extract` 추가. 이미지는 gemma4에 전달만 하고 저장하거나 로그에 남기지 않는다.
- `tests/extract.test.js`: 답변 파싱 단위 테스트 9개 (실습 서버 없이 실행).
- `tests/extract-eval.js`: 실제 스크린샷과 정답표를 비교하는 평가 스크립트. 결과를 표로 저장한다.
- `samples/`: 정답표 예시와 준비 방법. 실제 이미지는 `samples/private/`에 두고 커밋하지 않는다.

**테스트 방법**
1. `npm test` → 파싱 단위 테스트 통과 확인
2. 스크린샷 27장(기프티콘 10, 할인쿠폰 7, 이벤트 7, 혜택 아님 3)과 정답표 준비 (`samples/README.md`)
3. `node tests/extract-eval.js samples/private/answers.json --out docs/eval-2단계.md`

**다음 단계로 가는 조건:** 종류·기한 문구 24장 중 23장 이상, 브랜드 22장 이상 일치, 형식 오류 0건, 혜택 아닌 사진 3장 모두 걸러냄.
기준에 못 미치면 틀린 이미지를 보고 프롬프트를 고친 뒤 다시 평가하고, 고친 내용을 여기에 적는다.
