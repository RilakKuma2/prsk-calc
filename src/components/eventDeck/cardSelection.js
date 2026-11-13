// Adapted from sekai-statics/src/features/eventDeck/cardSelection.js for the calculator.
import { cardCharacterId } from './settings.js';

export function normalizeExcludedCardIds(value) {
    return [...new Set((Array.isArray(value) ? value : []).map(Number)
        .filter(id => Number.isSafeInteger(id) && id > 0).map(String))];
}

export function toggleExcludedCard(ids, cardId) {
    const next = new Set(normalizeExcludedCardIds(ids)), id = String(cardId);
    if (next.has(id)) next.delete(id); else next.add(id);
    return normalizeExcludedCardIds([...next]);
}

export const isBloomFestivalCard = card => card.type === 'Bloom Festival Limited'
    || Number(card.cardSupplyId) === 5 || card.skill_effect === '블페';
export const sortRecommendationCards = cards => [...cards].sort((a, b) =>
    Number(isBloomFestivalCard(b)) - Number(isBloomFestivalCard(a)) || Number(b.id) - Number(a.id));

export function partitionRecommendationCards(cards, excludedCardIds) {
    const excluded = new Set(normalizeExcludedCardIds(excludedCardIds));
    const sorted = sortRecommendationCards(cards.filter(card => Number(card.rarity) === 4
        && card.type !== 'Birthday' && card.type !== 'Anniversary'));
    return { excluded: sorted.filter(card => excluded.has(String(card.id))),
        available: sorted.filter(card => !excluded.has(String(card.id))) };
}

export function clearUnavailableLeaders(controls, cards, excludedCardIds) {
    const excluded = new Set(normalizeExcludedCardIds(excludedCardIds));
    const available = new Set(cards.filter(card => !excluded.has(String(card.id))).map(cardCharacterId));
    return { ...controls,
        leaderCharacterId: available.has(Number(controls.leaderCharacterId)) ? controls.leaderCharacterId : '',
        subLeaderCharacterId: available.has(Number(controls.subLeaderCharacterId)) ? controls.subLeaderCharacterId : '' };
}

export function captureCardPositions(root, cardId) {
    const id = normalizeExcludedCardIds([cardId])[0];
    const node = id && root?.querySelector(`[data-recommendation-card="${id}"]`);
    return new Map(node ? [[id, node.getBoundingClientRect()]] : []);
}

export function animateCardPositions(root, previous) {
    if (!root || !previous?.size || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    // Read all destination geometry before starting any animation. Alternating
    // getBoundingClientRect/animate for a full collection forces repeated layout.
    const movements = [];
    for (const [id, old] of previous) {
        if (!normalizeExcludedCardIds([id]).length) continue;
        const node = root.querySelector(`[data-recommendation-card="${id}"]`);
        if (!node || typeof node.animate !== 'function') continue;
        const next = node.getBoundingClientRect(), x = old.left - next.left, y = old.top - next.top;
        if (x || y) movements.push({ node, x, y });
    }
    for (const { node, x, y } of movements) node.animate([
        { transform: `translate(${x}px, ${y}px)` }, { transform: 'translate(0, 0)' },
    ], { duration: 180, easing: 'ease-out' });
}
