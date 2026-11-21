import React, { memo, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from '../../contexts/LanguageContext';
import { getCardCharacterId, getCardCharacterName, getCardTitle } from '../../utils/supportCardUtils';
import { EVENT_ATTRS, EVENT_MODE_ATTRS } from '../../utils/eventInfoUtils';
import CharacterSelector from './CharacterSelector';
import SupportCardThumbnail from './SupportCardThumbnail';

const characterId = card => Number(card.characterId) || getCardCharacterId(card);

const ExcludedCardTile = memo(function ExcludedCardTile({ card, excluded, masterRank, skillLevel, onToggle }) {
    const { t, language } = useTranslation();
    const name = `${getCardCharacterName(characterId(card), language)} ${getCardTitle(card)}`;
    return <button type="button" data-recommendation-card={card.id} aria-pressed={excluded}
        aria-label={t(excluded ? 'support.recommend_restore_card' : 'support.recommend_exclude_card', { name })} onClick={() => onToggle(card.id)}>
        <SupportCardThumbnail card={card} compact showLevels showSkillBadge masterRank={masterRank} skillLevel={skillLevel} />
    </button>;
});

export default function RecommendationExcludedCards({ cards, collection, excludedCardIds, onToggle, runtime }) {
    const { t, language } = useTranslation();
    const [character, setCharacter] = useState(null), [attributes, setAttributes] = useState([]);
    const root = useRef(null), positions = useRef(new Map());
    const onToggleRef = useRef(onToggle); onToggleRef.current = onToggle;
    const groups = useMemo(() => runtime.partitionRecommendationCards(cards, excludedCardIds), [runtime, cards, excludedCardIds]);
    const available = useMemo(() => groups.available.filter(card => (!character || characterId(card) === character)
        && (!attributes.length || attributes.includes(card.attribute || card.attr))), [groups.available, character, attributes]);
    useLayoutEffect(() => { runtime.animateCardPositions(root.current, positions.current); positions.current.clear(); }, [runtime, excludedCardIds]);
    const toggle = useCallback(id => { positions.current = runtime.captureCardPositions(root.current, id); onToggleRef.current(id); }, [runtime]);
    const grid = (items, excluded) => <div className="ebc-recommend-excluded-grid">{items.map(card => {
        const detail = collection.cardDetails?.[String(card.id)] || {};
        return <ExcludedCardTile key={card.id} card={card} excluded={excluded}
            masterRank={detail.masterRank || 0} skillLevel={detail.skillLevel || 1} onToggle={toggle} />;
    })}</div>;
    return <div ref={root} className="ebc-recommend-excluded">
        <section aria-label={t('support.recommend_excluded')}><h4>{t('support.recommend_excluded')} <span>{t('support.count_cards', { count: groups.excluded.length })}</span></h4>
            <p className="ebc-recommend-caption">{t('support.recommend_untrained_help')}</p>
            <p role="status" className="ebc-recommend-caption">{t('support.recommend_excluded_note')}</p>
            {groups.excluded.length ? grid(groups.excluded, true) : <p className="ebc-recommend-caption">{t('support.recommend_select_untrained')}</p>}
        </section>
        <section aria-label={t('support.recommend_owned')}><h4>{t('support.recommend_owned')} <span>{t('support.count_cards', { count: available.length })}</span></h4>
            <div className="ebc-recommend-card-filters">
                <CharacterSelector selectedId={character} onSelect={setCharacter} language={language}
                    ariaLabel={t('support.recommend_all_characters')} emptyLabel={t('support.recommend_all_characters')} />
                <div className="ebc-recommend-attribute-filters" role="group" aria-label={t('support.type')}>
                    {EVENT_ATTRS.filter(attr => !EVENT_MODE_ATTRS.includes(attr.key)).map(attr => <button type="button" key={attr.key} aria-pressed={attributes.includes(attr.key)}
                        aria-label={attr.label} title={attr.label} onClick={() => setAttributes(old => old.includes(attr.key) ? old.filter(key => key !== attr.key) : [...old, attr.key])}>
                        <img src={`${process.env.PUBLIC_URL || ''}/assets/event/attributes/${attr.file}`} alt="" />
                    </button>)}
                </div>
                <button type="button" className="ebc-area-open-btn" onClick={() => { setCharacter(null); setAttributes([]); }}>{t('support.recommend_filter_reset')}</button>
            </div>
            <p className="ebc-recommend-caption">{t('support.recommend_bloom_first')}</p>
            {available.length ? grid(available, false) : <p className="ebc-recommend-caption">{t('support.no_cards')}</p>}
        </section>
    </div>;
}
