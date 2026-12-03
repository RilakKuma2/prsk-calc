// 추천덱 화면 번역. 정리사이트에서 복사한 한국어 문구를 그대로 키로 쓰고,
// 일본어·영어 사전에 없으면 한국어를 보여준다. {name} 자리는 vars로 채운다.
import { useCallback } from 'react';
import { useTranslation } from '../../contexts/LanguageContext';
import { characterMapping } from './characterMapping';

const JA = {
    '이벤트 보너스 정보를 불러오지 못했어요.': 'イベントボーナス情報を読み込めませんでした。', '고정한 캐릭터의 보유 카드가 없어요.': '固定したキャラクターの所持カードがありません。',
    '리더와 서브리더는 서로 다른 캐릭터로 선택해주세요.': 'リーダーとサブリーダーは別のキャラクターを選んでください。', '추천에 사용 가능한 서로 다른 캐릭터 5명의 카드가 필요해요.': 'おすすめに使える異なるキャラクター5人分のカードが必要です。',
    // 모달
    '이벤트 최적덱': 'イベント最適編成', '미육성 카드': '未育成カード', '에어리어 일괄 적용': 'エリアアイテム一括適用', '에어리어': 'エリアアイテム',
    '에어리어/마셐': 'エリア/マイセカ',
    '미입력': '未入力', '미입력 항목': '未入力の項目', '← 에어리어': '← エリアアイテム', '← 추천덱': '← おすすめ編成',
    '다른 멤버 내부치 %': '他メンバーの内部値 %', '다른 멤버 종합력': '他メンバーの総合力', '기본값으로': 'デフォルトに戻す',
    '멀티 엔비 5불. 캔버스 제작 기준': 'マルチ エンヴィー 5炊き・キャンバス制作基準', '인겜 계정정보 불러오기': 'ゲーム内アカウント情報を読み込む',
    '내부치/종합력 위주 덱은 최고효율 대비 95% 이상만': '内部値・総合力重視の編成は最高効率の95%以上のみ',
    '보유 정보의 다른 값을 먼저 확인해주세요.': '所持情報の異なる値を先に確認してください。', '닫기': '閉じる',
    '저장된 정보를 불러오지 못했어요.': '保存された情報を読み込めませんでした。', '다시 시도': '再試行',
    '추천할 수 있는 보유 카드가 부족해요.': 'おすすめできる所持カードが足りません。', '추천 {n}': 'おすすめ {n}', '적용': '適用',
    '리더': 'リーダー', '서브': 'サブ', '상점 {points}pt': 'ショップ {points}pt', '5불 이벤트 점수': '5炊きイベントポイント',
    '종합력 {value}': '総合力 {value}', '이벤트 보너스 {value}%': 'イベントボーナス {value}%', '내부치': '内部値', '리더 스킬': 'リーダースキル',
    '데이터를 불러오는 중': 'データを読み込み中', '보유 카드로 덱을 비교하는 중': '所持カードで編成を比較中', '엔비 점수를 계산하는 중': 'エンヴィーのスコアを計算中',
    '추천덱 데이터를 불러오지 못했어요.': 'おすすめ編成のデータを読み込めませんでした。', '덱을 계산하지 못했어요. 다시 시도해주세요.': '編成を計算できませんでした。もう一度お試しください。',
    '이 브라우저에서는 덱 계산을 시작하지 못했어요.': 'このブラウザでは編成の計算を開始できませんでした。',
    '최고 효율': '最高効率', '인선 위주': '特効メンバー重視', '내부치 우선': '内部値優先', '리더 스킬 · 이벤포 우선': 'リーダースキル・イベポ優先',
    '유닛 통일': 'ユニット統一', '고마랭 비인선': '高マスランク非特効', '종합력 우선': '総合力優先',
    // 컨트롤
    'WL': 'WL', '총집편': '総集編', '스까': '混合', '현재 인선': '現在の特効', '자동': '自動', '서브리더': 'サブリーダー',
    '리더·서브리더 초기화': 'リーダー・サブリーダーをリセット', '초기화': 'リセット', '이벤트 속성': 'イベント属性', '이벤트 유닛': 'イベントユニット',
    '이벤트 인선': 'イベント特効メンバー', '스까 이벤트 인선': '混合イベントの特効メンバー', '{name} 참가 유닛': '{name} の参加ユニット',
    // 서폿덱
    '서폿덱 배율': 'サポートデッキ倍率', '이론치 {value}%': '理論値 {value}%', '상점 배율': 'ショップ倍率', '서폿덱 상점 배율': 'サポートデッキのショップ倍率',
    // 에어리어
    '일괄 적용': '一括適用', '칭호 종합력': '称号の総合力', '인겜 저장값 사용': 'ゲーム内の保存値を使う', '유닛 효과': 'ユニット効果',
    '게이트': 'ゲート', '{name} 에어리어': '{name} エリアアイテム', '{name} 게이트 레벨': '{name} ゲートレベル', '공용 에어리어': '共通エリアアイテム',
    '복수 유닛 편성 효과': '複数ユニット編成効果', '타입 효과': 'タイプ効果', '누이': 'ぬい', '캐랭': 'キャラランク', '공용 효과 포함': '共通効果を含む',
    '보유값 적용': '所持値を適用', '{name} 누이 보너스': '{name} ぬいボーナス', '{name} 캐릭터 랭크': '{name} キャラクターランク',
    '모든 유닛·타입·캐릭터에 같은 수치를 적용해요. 캐릭터 값은 공용 효과를 포함해요.': 'すべてのユニット・タイプ・キャラクターに同じ値を適用します。キャラクターの値は共通効果を含みます。',
    '유닛 에어리어': 'ユニットのエリアアイテム', '타입 에어리어': 'タイプのエリアアイテム', '캐릭터 에어리어': 'キャラクターのエリアアイテム',
    '일괄 {name}': '一括 {name}', '누이 보너스': 'ぬいボーナス', '보유값 자동': '所持値で自動', '일괄 누이 보너스': '一括 ぬいボーナス',
    // 미입력 항목
    '카드 정보': 'カード情報', '누이(마셐가구)': 'ぬい(マイセカ家具)',
    // 미육성 카드
    '{name} 추천에 다시 사용': '{name} をおすすめに再び使う', '{name} 추천에서 제외': '{name} をおすすめから除外', '추천 제외 카드': 'おすすめ除外カード',
    '추천 제외': 'おすすめ除外', '{count}장': '{count}枚', '미각성 블룸페스 등 추천덱에 넣지 않을 카드를 넣어주세요.': '未特訓のブルフェスなど、おすすめ編成に入れないカードを選んでください。',
    '위 목록의 카드는 추천에 사용하지 않아요. 다시 누르면 아래로 돌아가요.': '上のカードはおすすめに使いません。もう一度押すと下に戻ります。',
    '아래 보유 카드에서 미육성 카드를 선택해주세요.': '下の所持カードから未育成のカードを選んでください。', '보유 카드': '所持カード',
    '블룸페스 카드를 먼저 표시해요.': 'ブルフェスカードを先に表示します。', '조건에 맞는 보유 카드가 없어요.': '条件に合う所持カードがありません。',
    // 필터
    '캐릭터': 'キャラクター', '{name} 선택': '{name}を選択', '캐릭터 선택 (다중선택)': 'キャラクター選択(複数選択)', '자동 선택': '自動選択', '해제': '解除',
    '유닛': 'ユニット', '유닛 전체 선택 해제': 'ユニットの選択をすべて解除', '전체 보기': 'すべて表示', '버싱 범위': 'バチャシン範囲', '(원시)': '(無印)',
    '버추얼 싱어': 'バーチャル・シンガー', '기타': 'その他',
    '레어리티': 'レアリティ', '속성': '属性', '종류': '種類', '카드 종류': 'カードの種類', '스킬': 'スキル', '날짜': '日付',
    '날짜 범위 (출시일 기준)': '日付範囲(実装日基準)', '시작일': '開始日', '종료일': '終了日', '날짜 초기화': '日付をリセット',
    '선택': '選択', '불러오는 중': '読み込み中',
    // 속성·유닛
    '쿨': 'クール', '퓨어': 'ピュア', '미스테리어스': 'ミステリアス', '해피': 'ハッピー', '큐트': 'キュート', '복수 유닛': '複数ユニット',
    '원더랜즈×쇼타임': 'ワンダーランズ×ショウタイム', '25시, 나이트코드에서.': '25時、ナイトコードで。',
};

const EN = {
    '이벤트 보너스 정보를 불러오지 못했어요.': 'Couldn’t load event bonus info.', '고정한 캐릭터의 보유 카드가 없어요.': 'You have no cards for the fixed character.',
    '리더와 서브리더는 서로 다른 캐릭터로 선택해주세요.': 'Choose different characters for leader and sub-leader.', '추천에 사용 가능한 서로 다른 캐릭터 5명의 카드가 필요해요.': 'Cards from 5 different characters are needed.',
    '이벤트 최적덱': 'Best Event Decks', '미육성 카드': 'Untrained Cards', '에어리어 일괄 적용': 'Bulk Area Items', '에어리어': 'Area Items',
    '에어리어/마셐': 'Area/MySekai',
    '미입력': 'not entered', '미입력 항목': 'Missing inputs', '← 에어리어': '← Area Items', '← 추천덱': '← Recommended Decks',
    '다른 멤버 내부치 %': 'Other members’ skill %', '다른 멤버 종합력': 'Other members’ power', '기본값으로': 'Reset to defaults',
    '멀티 엔비 5불. 캔버스 제작 기준': 'Multi Envy, 5× energy, canvas crafting', '인겜 계정정보 불러오기': 'Import in-game account info',
    '내부치/종합력 위주 덱은 최고효율 대비 95% 이상만': 'Skill/power-focused decks keep at least 95% of the best efficiency',
    '보유 정보의 다른 값을 먼저 확인해주세요.': 'Please resolve the conflicting owned data first.', '닫기': 'Close',
    '저장된 정보를 불러오지 못했어요.': 'Couldn’t load the saved data.', '다시 시도': 'Retry',
    '추천할 수 있는 보유 카드가 부족해요.': 'Not enough owned cards to recommend a deck.', '추천 {n}': 'Pick {n}', '적용': 'Apply',
    '리더': 'Leader', '서브': 'Sub', '상점 {points}pt': 'Shop {points}pt', '5불 이벤트 점수': 'Event points (5× energy)',
    '종합력 {value}': 'Power {value}', '이벤트 보너스 {value}%': 'Event bonus {value}%', '내부치': 'Skill', '리더 스킬': 'Leader skill',
    '데이터를 불러오는 중': 'Loading data', '보유 카드로 덱을 비교하는 중': 'Comparing decks from your cards', '엔비 점수를 계산하는 중': 'Calculating Envy scores',
    '추천덱 데이터를 불러오지 못했어요.': 'Couldn’t load recommendation data.', '덱을 계산하지 못했어요. 다시 시도해주세요.': 'Couldn’t calculate decks. Please try again.',
    '이 브라우저에서는 덱 계산을 시작하지 못했어요.': 'Deck calculation couldn’t start in this browser.',
    '최고 효율': 'Best efficiency', '인선 위주': 'Event members', '내부치 우선': 'Skill first', '리더 스킬 · 이벤포 우선': 'Leader skill · event points',
    '유닛 통일': 'Single unit', '고마랭 비인선': 'High MR non-event', '종합력 우선': 'Power first',
    'WL': 'WL', '총집편': 'Memories', '스까': 'Mixed', '현재 인선': 'Current members', '자동': 'Auto', '서브리더': 'Sub-leader',
    '리더·서브리더 초기화': 'Reset leader and sub-leader', '초기화': 'Reset', '이벤트 속성': 'Event attribute', '이벤트 유닛': 'Event unit',
    '이벤트 인선': 'Event members', '스까 이벤트 인선': 'Mixed event members', '{name} 참가 유닛': '{name} unit',
    '서폿덱 배율': 'Support deck bonus', '이론치 {value}%': 'Max {value}%', '상점 배율': 'Shop bonus', '서폿덱 상점 배율': 'Support deck shop bonus',
    '일괄 적용': 'Apply to all', '칭호 종합력': 'Title power', '인겜 저장값 사용': 'Use saved in-game values', '유닛 효과': 'Unit effects',
    '게이트': 'Gate', '{name} 에어리어': '{name} area item', '{name} 게이트 레벨': '{name} gate level', '공용 에어리어': 'Shared area item',
    '복수 유닛 편성 효과': 'Multi-unit deck effect', '타입 효과': 'Attribute effects', '누이': 'Plush', '캐랭': 'Char. rank', '공용 효과 포함': 'Includes shared effect',
    '보유값 적용': 'Use owned values', '{name} 누이 보너스': '{name} plush bonus', '{name} 캐릭터 랭크': '{name} character rank',
    '모든 유닛·타입·캐릭터에 같은 수치를 적용해요. 캐릭터 값은 공용 효과를 포함해요.': 'Applies the same value to every unit, attribute and character. Character values include the shared effect.',
    '유닛 에어리어': 'Unit area item', '타입 에어리어': 'Attribute area item', '캐릭터 에어리어': 'Character area item',
    '일괄 {name}': 'All: {name}', '누이 보너스': 'Plush bonus', '보유값 자동': 'Auto from owned', '일괄 누이 보너스': 'All: plush bonus',
    '카드 정보': 'Card info', '누이(마셐가구)': 'Plush (MySekai furniture)',
    '{name} 추천에 다시 사용': 'Use {name} in recommendations again', '{name} 추천에서 제외': 'Exclude {name} from recommendations', '추천 제외 카드': 'Excluded cards',
    '추천 제외': 'Excluded', '{count}장': '{count}', '미각성 블룸페스 등 추천덱에 넣지 않을 카드를 넣어주세요.': 'Add cards to keep out of recommendations, such as untrained Bloom Festival cards.',
    '위 목록의 카드는 추천에 사용하지 않아요. 다시 누르면 아래로 돌아가요.': 'Cards above aren’t used in recommendations. Tap again to move them back down.',
    '아래 보유 카드에서 미육성 카드를 선택해주세요.': 'Pick untrained cards from your cards below.', '보유 카드': 'Owned cards',
    '블룸페스 카드를 먼저 표시해요.': 'Bloom Festival cards are shown first.', '조건에 맞는 보유 카드가 없어요.': 'No owned cards match the filters.',
    '캐릭터': 'Character', '{name} 선택': 'Choose {name}', '캐릭터 선택 (다중선택)': 'Choose characters (multiple)', '자동 선택': 'Auto', '해제': 'Clear',
    '유닛': 'Unit', '유닛 전체 선택 해제': 'Clear all units', '전체 보기': 'Show all', '버싱 범위': 'Virtual Singer scope', '(원시)': '(original)',
    '버추얼 싱어': 'Virtual Singer', '기타': 'Other',
    '레어리티': 'Rarity', '속성': 'Attribute', '종류': 'Type', '카드 종류': 'Card type', '스킬': 'Skill', '날짜': 'Date',
    '날짜 범위 (출시일 기준)': 'Date range (release date)', '시작일': 'From', '종료일': 'To', '날짜 초기화': 'Reset dates',
    '선택': 'Select', '불러오는 중': 'Loading',
    '쿨': 'Cool', '퓨어': 'Pure', '미스테리어스': 'Mysterious', '해피': 'Happy', '큐트': 'Cute', '복수 유닛': 'Multi-unit',
    '원더랜즈×쇼타임': 'Wonderlands×Showtime', '25시, 나이트코드에서.': '25-ji, Nightcord de.',
};

const DICTIONARIES = { ja: JA, en: EN };

export function translateEventDeck(language, text, vars) {
    let value = DICTIONARIES[language]?.[text] ?? text;
    if (vars) for (const [key, replacement] of Object.entries(vars)) value = value.split(`{${key}}`).join(String(replacement));
    return value;
}

// 캐릭터 이름은 한국어가 식별자이므로 표시할 때만 바꾼다.
export function characterDisplayName(name, language) {
    const info = characterMapping[name];
    if (!info || language === 'ko' || !DICTIONARIES[language]) return name;
    if (language === 'ja') return info.jpName.split(' ').pop();
    return info.engName === 'meiko' || info.engName === 'kaito' ? info.engName.toUpperCase()
        : info.engName.charAt(0).toUpperCase() + info.engName.slice(1);
}

export function useEventDeckText() {
    const { language } = useTranslation();
    const tr = useCallback((text, vars) => translateEventDeck(language, text, vars), [language]);
    const name = useCallback(value => characterDisplayName(value, language), [language]);
    return { tr, name, language };
}

export const numberLocale = language => (language === 'ja' ? 'ja-JP' : language === 'en' ? 'en-US' : 'ko-KR');
