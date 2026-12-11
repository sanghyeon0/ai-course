# 테스트 자료

실제 기프티콘·쿠폰 이미지는 바코드가 돈과 같으므로 `samples/private/` 폴더에 두고 커밋하지 않는다.
(`.gitignore`에 들어 있다.)

## 2단계 평가 준비

1. `samples/private/` 폴더를 만들고 스크린샷을 넣는다.
   - 기프티콘 10장, 할인쿠폰 7장, 이벤트 7장, 혜택이 아닌 사진 3장
   - 이미 사용했거나 만료된 것을 쓰고, 바코드와 쿠폰 번호는 가린다.
2. `answers.example.json`을 복사해 `samples/private/answers.json`을 만들고 정답을 적는다.
   - `type`: 기프티콘 / 할인쿠폰 / 이벤트 / 해당없음
   - `brand`: 브랜드 이름
   - `deadline`: 유효기간이나 응모 마감일 (YYYY-MM-DD). 해당없음이면 null
3. 실행: `node tests/extract-eval.js samples/private/answers.json --out docs/eval-2단계.md`
4. 결과 표를 `docs/test-report.md`의 2단계 칸에 옮긴다. 결과 파일에는 이미지가 들어가지 않으므로 커밋해도 된다.
