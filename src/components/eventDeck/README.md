# 계산기 추천덱 화면

`sekai-statics/src/features/eventDeck/EventDeckModal.tsx`의 화면과 Controls·AreaSettings·SupportInputs·ExcludedCards를 복사해 계산기에 연결했다. 이벤트 배너 선택은 제외하며 계산기의 현재 이벤트를 사용한다. 적용 버튼과 카드 이미지는 기존 계산기 기능을 유지한다.

`common/`은 해당 화면에서 쓰는 정리사이트 필터·드롭다운·버튼의 복사본이다. `metadata.js`, `filters.js`, `CardThumbnail.js`와 `compat.css`가 계산기의 자료·이미지·스타일을 연결한다. 정리사이트나 다른 포크로 자동 동기화하지 않는다.

계산 엔진은 기존 인식 런타임의 공유 Worker를 사용한다. 에어리어는 계산기 활성 프리셋에 반영한다. 캐릭터 입력은 공용 효과를 포함한 인앱 표시값이며, 공용 값 하나를 기본분과 혼합 유닛 추가분에 사용한다. 리더·제외 목록·별도 계산 설정은 기존 `ebc_` 저장 경로를 사용한다.

메인 바로가기는 `StandaloneRecommendation`을 lazy 로드하여 추천덱만 연다. 계정 미입력 시에도 같은 창에서 불러오기를 안내한다. 적용 시 Worker의 `scoreUp`을 포함한 스킬 5개·종합력·이벤트 배율을 메인 덱에 함께 반영한다. 시뮬 내부 추천은 기존 시뮬 덱에 적용하며 화면 컴포넌트는 같은 것을 사용한다.
