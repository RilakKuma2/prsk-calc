# JP / KR 서버 선택

## 서버 선택 기능

설정 메뉴 맨 아래에서 선택한다. 기본은 JP이며 이 브라우저의
`prskCalcServerV1`에 저장한다. 언어·테마·공용 로그인 모듈과 독립적이다.

| 항목 | JP | KR |
| --- | --- | --- |
| 현재 이벤트·D-day·이벤트 보너스 | 기존 JP API | kasset의 실제 KR 마스터 |
| 현재 이벤트 배너 | 기존 JP 어셋 | kasset의 KR 배너와 KR 글자 |
| 이벤런 표·예측·그래프 | 기존 JP 데이터 | krapi의 분당 랭킹·KR 예측 파일·KR 기록 |
| 랭킹판 링크 | run.rilaksekai.com + jp.seka.ing 예비 버튼 | kr.rilaksekai.com, 예비 버튼 없음 |
| 친구코드 불러오기 | 기존 기본·보조 API | krapi.rilaksekai.com/api, JP로 재시도하지 않음 |
| 캐랭 입력·챌라 EXP·이론치 | JP suite | KR suite, 서버별 캐시·카드 출시일 적용 |
| 상단 마이세카 날씨 | 표시 | 숨김 |
| 달력 | 기존 일정 데이터 | JP 이벤트만 날짜를 1년 뒤로 이동, JP 배너 사용 |

랭킹판 버튼은 한국어에서 로그인 없이 표시한다. 일본어·영어에서는
초대코드 권한(`user.canAccessModeling`)이 있는 계정에만 표시한다.

KR 순위 표는 기본적으로 10·20·30·40·50·100·200·300·400·500·1000위만 표시한다.
TOP 10을 펼치면 1~9위가 앞에 추가되며 10위는 중복하지 않는다.
KR 달력의 배너 캐릭터는 JP 이벤트의 `bannerGameCharacterUnitId`를
JP `gameCharacterUnits`에 연결해 찾는다. 스토리 참여자 순서로 추측하지 않는다.
이벤트 색상 줄은 주 단위로 이어 표시해 배너와 캐릭터를 크게 보여준다.
배너·아이콘은 처음 보이는 구간에 한 번만 표시하고 다음 주의 색상 줄에는 반복하지 않는다.

KR 달력은 출시 시차를 참고하는 일정이며 실제 한섭 일정과 다를 수 있다.
윤년 2월 29일은 다음 해 2월 28일로 옮긴다. 현재 이벤트 헤더는 이 추정 달력을
사용하지 않고 실제 KR 날짜를 사용한다. 친구코드 입력 기록과 이벤트 캐시는
서버별로 분리한다. KR 입력은 JP 계정의 저장된 친구코드를 덮어쓰지 않는다.

`config/servers.js`가 주소·선택 저장, `contexts/ServerContext.js`가 화면 상태를
담당한다. KR API의 공개 인코딩과 JP 호환 랭킹 변환은 `utils/koreanRanking.js`에
있다. 캐랭의 마스터·가구·대사 표는 선택 서버의 suite를 사용한다. 카드 설명·스킬 정보,
곡 메타데이터와 에어리어 효과 표는 기존 공용 소스를 유지한다. KR의 150단계 챌라
이론치는 KR 단계 보상을 합산하며 JP의 151단계 이후 이력·저장본을 사용하지 않는다.
KR 구형 마스터에서 생략된 챌라 보상은 단계당 1 EXP로 읽는다. KR 카드 집계는 KR
원본을 기준으로 하며 JP 설명 자료에 없는 카드와 출시일이 불명확한 카드도 포함한다.

Oracle의 기존 11시 KR CDN 작업이 마스터 파일을 갱신한다. Nginx에서 해당
디렉터리를 `:ro,z`로 마운트하고 `deploy/kasset-public-masters.conf`를 kasset
서버 블록에 둔다. 마스터 JSON은 5분 캐시하며 원본 파일을 직접 제공한다. KR 마스터 갱신 작업은
수신한 마스터의 변환 JSON을 전부 보관하며, 공개 경로는 위 설정의 표 목록으로 제한한다.
`kr-assets`는 Mac에서 교차 빌드한 `deploy/bin/sekai-kr`을 읽기 전용으로 마운트한다.
서버에서는 컴파일하지 않으며 전체 추출 여부는 `origin-export-all.json`으로 확인한다.
계정·토큰 파일은 이 경로에 두거나 공개하지 않는다.

KR 글자에는 Google Fonts의 변경하지 않은 Fredoka variable TTF를 사용한다.
[원본](https://github.com/google/fonts/tree/main/ofl/fredoka),
[SIL OFL 1.1](https://github.com/google/fonts/blob/main/ofl/fredoka/OFL.txt).
폰트는 `src/assets/fonts/fredoka`, 라이선스 사본은 `public/fonts/fredoka/OFL.txt`에 있다.
