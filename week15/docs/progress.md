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
