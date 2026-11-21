# prsk-calc

`rilaksekai.com` 계산기 프런트엔드입니다. React + Vite와 Bun 1.4.4를 사용합니다.

```bash
bun install --frozen-lockfile
bun run start     # 개발 서버: 3000
bun run build     # build/ 생성, 인식 자료 갱신 포함
bun run preview   # 빌드 결과 확인
bun run test      # 기존 Vitest 검사
```

- 패키지 추가·삭제는 `bun add`·`bun remove`를 사용하고 `bun.lock`을 함께 커밋합니다.
- `npm start`와 `npm run dev`는 인식 자료 갱신 후 Bun에서 개발 서버를 실행합니다. `npm run build`와 `npm run deploy`도 Bun을 사용합니다.
- 환경 파일은 Vite가 모드에 맞춰 읽도록 Bun의 자동 `.env` 로딩을 끕니다.
- `bun run deploy`는 전처리·빌드 후 기존 GitHub Pages 배포를 실행합니다.
