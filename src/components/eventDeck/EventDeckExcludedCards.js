// Adapted from sekai-statics/src/features/eventDeck/EventDeckExcludedCards.tsx for the calculator.
import { memo, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import CardFilterBar from './common/CardFilterBar';
import CardThumbnail from './CardThumbnail';
import { applyCardFilters, filterOptions } from './filters';
import { getCharacterNameById } from './characterMapping.js';
import { cardCharacterId } from './settings.js';
import { partitionRecommendationCards, captureCardPositions, animateCardPositions } from './cardSelection.js';
const ExcludedCardTile = memo(function ExcludedCardTile({ card, excluded, masterRank, skillLevel, onToggle }) {
    const label = `${getCharacterNameById(cardCharacterId(card))} ${card.title_kr || card.title || card.prefix || card.id}`;
    return <button type="button" data-recommendation-card={card.id} aria-pressed={excluded} aria-label={`${label} ${excluded ? '추천에 다시 사용' : '추천에서 제외'}`} onClick={() => onToggle(card.id)}>
        <CardThumbnail card={card} characterId={cardCharacterId(card)} size="100%" disableHover showTypeBadge masterRank={masterRank} skillLevel={skillLevel}/>
    </button>;
});
export default function EventDeckExcludedCards({ cards, collection, excludedCardIds, onToggle, popupContainer }) {
    const [characters, setCharacters] = useState([]), [attributes, setAttributes] = useState([]);
    const root = useRef(null), positions = useRef(new Map());
    const onToggleRef = useRef(onToggle);
    onToggleRef.current = onToggle;
    const normalizedCards = useMemo(() => cards.map(card => card.character ? card : { ...card,
        character: getCharacterNameById(cardCharacterId(card)) }), [cards]);
    const groups = useMemo(() => partitionRecommendationCards(normalizedCards, excludedCardIds), [normalizedCards, excludedCardIds]);
    const available = useMemo(() => applyCardFilters(groups.available, characters, [], [], [], attributes), [groups.available, characters, attributes]);
    useLayoutEffect(() => { animateCardPositions(root.current, positions.current); positions.current.clear(); }, [excludedCardIds]);
    const toggle = useCallback((id) => { positions.current = captureCardPositions(root.current, id); onToggleRef.current(id); }, []);
    const grid = (items, excluded) => <div className="event-deck-excluded-grid">{items.map(card => {
            const detail = collection.cardDetails?.[String(card.id)] || {};
            return <ExcludedCardTile key={card.id} card={card} excluded={excluded} masterRank={detail.masterRank || 0} skillLevel={detail.skillLevel || 1} onToggle={toggle}/>;
        })}</div>;
    return <div ref={root} className="event-deck-excluded">
        <section aria-label="추천 제외 카드"><h3>추천 제외 <span>{groups.excluded.length}장</span></h3>
            <p className="event-deck-note">미각성 블룸페스 등 추천덱에 넣지 않을 카드를 넣어주세요.</p>
            <p className="event-deck-note" role="status">위 목록의 카드는 추천에 사용하지 않아요. 다시 누르면 아래로 돌아가요.</p>
            {groups.excluded.length ? grid(groups.excluded, true) : <p className="event-deck-note">아래 보유 카드에서 미육성 카드를 선택해주세요.</p>}
        </section>
        <section aria-label="보유 카드"><h3>보유 카드 <span>{available.length}장</span></h3>
            <CardFilterBar characterAttributeOnly hideRarity filterOptions={filterOptions} popupContainer={popupContainer} selectedChars={characters} setSelectedChars={setCharacters} selectedAttributes={attributes} setSelectedAttributes={setAttributes} onReset={() => { setCharacters([]); setAttributes([]); }}/>
            <p className="event-deck-note">블룸페스 카드를 먼저 표시해요.</p>
            {available.length ? grid(available, false) : <p className="event-deck-note">조건에 맞는 보유 카드가 없어요.</p>}
        </section>
    </div>;
}
