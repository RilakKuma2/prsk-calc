import { fetchJsonWithTimeout } from './dataLoader';
import { getServerConfig } from '../config/servers';
import { selectCurrentOrLatestEvent } from './eventInfoUtils';
import { getCardCharacterId } from './supportCardUtils';
import { readJsonStorage } from './safeStorage';
import { eventDeckAreaValue, eventDeckCommonBonus, eventDeckGate, eventDeckRank, eventDeckNui } from '../components/eventDeck/settings';
import { eventDeckEventContext } from '../components/eventDeck/eventSettings';
import { calculateInternalValue, calculateSlotSkillValues } from './deckUtils';
import { uiText } from './uiText';

const UNITS = { none: 'vs', light_sound: 'leoneed', idol: 'mmj', street: 'vbs', theme_park: 'wxs', school_refusal: 'niigo' };
const MASTERS = ['eventDeckBonuses', 'gameCharacterUnits', 'eventCards', 'eventRarityBonusRates', 'eventCardBonusLimits', 'worldBloomDifferentAttributeBonuses'];
const numeric = value => Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0;
export const WL_SUPPORT_THEORY = 465;
export const normalizeRecommendationSupportBonus = value => value === '' || value == null || !Number.isFinite(Number(value))
    ? 300 : Math.min(WL_SUPPORT_THEORY, numeric(value));

export function hasImportedCardInfo(collection) {
    const owned = new Set((Array.isArray(collection?.ownedCardIds) ? collection.ownedCardIds : []).map(String));
    return (Array.isArray(collection?.importedCardIds) ? collection.importedCardIds : []).some(id => owned.has(String(id)));
}

export function recommendedMainDeckValues(deck, cards) {
    if (deck.members?.length !== 5) throw Error(uiText(uiText('추천덱의 카드 정보를 확인할 수 없어요.')));
    const byId = new Map(cards.map(card => [Number(card.id), card]));
    const slots = deck.members.map(member => ({ card: byId.get(Number(member.cardId)), skillLevel: member.skillLevel, isAwakened: true }));
    if (slots.some(slot => !slot.card)) throw Error(uiText(uiText('추천덱의 카드 정보를 확인할 수 없어요.')));
    const computed = calculateSlotSkillValues(slots), keys = ['leader', 'member2', 'member3', 'member4', 'member5'];
    const values = { totalPower: Math.round(deck.power), eventBonus: Number(deck.bonus.toFixed(1)),
        isManualTotalPowerEdit: false, isManualEventBonusEdit: false, isManualInternalEdit: false,
        loadedSkillLevels: {}, loadedSkillRanges: {}, loadedBloomFesOriginalMembers: {}, loadedVSBloomFesMembers: {}, useBloomFes: false };
    deck.members.forEach((member, index) => {
        const key = keys[index], level = Number(member.skillLevel) || 1;
        const actual = member.scoreUp != null && Number.isFinite(Number(member.scoreUp)) ? Number(member.scoreUp) : computed[index].skillValue;
        const delta = actual - computed[index].skillValue;
        values[index === 0 ? 'skillLeader' : `skillMember${index + 1}`] = actual;
        values.loadedSkillLevels[key] = level;
        values.loadedSkillRanges[key] = computed[index].ranges.map((value, i) => i === 0 ? 0 : Math.max(0, value + delta));
    });
    values.internalValue = String(calculateInternalValue(values));
    return values;
}

// Adapt the active simulator preset only. Theory presets and the main site's
// personal event-deck settings must never influence the calculator's search.
export function recommendationSettings(area = {}) {
    const areaOverrides = {}, gateLevels = {}, characterRanks = {}, nuiOverrides = {};
    const common = numeric(area.multiUnit);
    for (const [unit, mapped] of Object.entries(UNITS)) {
        areaOverrides[`unit:${mapped}`] = numeric(area.units?.[unit]);
        gateLevels[mapped] = numeric(area.gates?.[unit]);
    }
    for (const attr of ['cool', 'pure', 'mysterious', 'happy', 'cute']) areaOverrides[`attribute:${attr}`] = numeric(area.attrs?.[attr]);
    for (let id = 1; id <= 26; id++) {
        areaOverrides[`character:${id}`] = Math.max(0, +(numeric(area.characters?.[id]?.area) - common).toFixed(6));
        characterRanks[id] = numeric(area.characters?.[id]?.rank);
        nuiOverrides[id] = numeric(area.characters?.[id]?.nui);
    }
    return { useStoredAreas: false, titlePower: numeric(area.titlePower), commonBonus: common, multiUnitBonus: numeric(area.multiUnit),
        areaOverrides, gateLevels, characterRanks, nuiOverrides };
}

export function recommendationControls(override = {}, isWorldLink = false) {
    return {
        eventAttribute: isWorldLink ? 'wl' : override.attr === 'wl' ? '' : override.attr || '',
        eventUnit: UNITS[override.unit] || (override.isMix || override.detailOpen ? 'mix' : ''),
        eventCharacters: Object.fromEntries(Object.entries(override.characters || {}).map(([id, unit]) => [id, UNITS[unit] || 'vs'])),
        eventCharacterOrder: (override.characterOrder || Object.keys(override.characters || {})).map(String),
    };
}

export function simulatorAreaFromRecommendation(settings, previous = {}, effects = {}, nui = {}) {
    const common = eventDeckCommonBonus(settings, effects);
    const base = { ...previous };
    delete base.commonBase;
    return { ...base, multiUnit: common, titlePower: settings.titlePower,
        units: Object.fromEntries(Object.entries(UNITS).map(([key, unit]) => [key, eventDeckAreaValue(settings, effects, `unit:${unit}`)])),
        gates: Object.fromEntries(Object.entries(UNITS).map(([key, unit]) => [key, eventDeckGate(settings, unit)])),
        attrs: Object.fromEntries(['cool', 'pure', 'mysterious', 'happy', 'cute'].map(attr => [attr, eventDeckAreaValue(settings, effects, `attribute:${attr}`)])),
        characters: Object.fromEntries(Array.from({ length: 26 }, (_, index) => {
            const id = String(index + 1);
            return [id, { ...previous.characters?.[id], area: +(eventDeckAreaValue(settings, effects, `character:${id}`) + common).toFixed(6),
                rank: eventDeckRank(settings, id), nui: eventDeckNui(settings, nui, id) }];
        })) };
}

export function simulatorEventFromRecommendation(controls, event, masters, fallback = {}) {
    const context = eventDeckEventContext(event, masters, controls);
    const units = Object.fromEntries(Object.entries(UNITS).map(([key, unit]) => [unit, key]));
    const changedUnit = controls.eventUnit && controls.eventUnit !== 'mix' && controls.eventUnit !== context.actualUnit;
    const actualCharacters = Object.fromEntries(context.rows.map(row => context.unitsById.get(row.gameCharacterUnitId)).filter(Boolean)
        .map(row => [row.gameCharacterId, row.gameCharacterId <= 20 ? Object.keys(UNITS)[1 + Math.floor((row.gameCharacterId - 1) / 4)] : row.unit === 'piapro' ? 'none' : row.unit]));
    const characters = context.characters ? Object.fromEntries(Object.entries(context.characters).map(([id, unit]) => [id, units[unit] || 'none']))
        // 총집편 with a unit uses the calculator's unit rule (no VS subunit members).
        : changedUnit || (context.isMemories && context.unit) ? {} : Object.keys(actualCharacters).length ? actualCharacters : fallback.characters || {};
    const unit = context.unit || (controls.eventUnit !== 'mix' ? context.actualUnit : '');
    return { ...fallback, attr: context.attribute || fallback.attr || '', unit: units[unit] || '', isMix: unit === 'mix' || (!unit && Object.keys(characters).length > 0),
        detailOpen: controls.eventUnit === 'mix', characters, characterOrder: controls.eventCharacterOrder?.length ? controls.eventCharacterOrder : Object.keys(characters),
        eventCardIds: event.eventCards || [] };
}

export async function loadDeckRecommendationInput({ cards, collection, areaSettings, eventOverride, isWorldLink, supportBonus }) {
    const server = getServerConfig(), base = process.env.PUBLIC_URL || '';
    const [events, tables, chart, rules, allCards] = await Promise.all([
        fetchJsonWithTimeout(server.eventsUrl),
        Promise.all(MASTERS.map(name => fetchJsonWithTimeout(`${server.suiteBase}/${name}.json`))),
        fetchJsonWithTimeout(`${base}/recognition/live-score/charts/74-expert.json`),
        fetchJsonWithTimeout(`${base}/recognition/live-score/rules.json`),
        cards?.length ? Promise.resolve(cards) : fetchJsonWithTimeout(server.cardsUrl),
    ]);
    const current = selectCurrentOrLatestEvent(events);
    if (!current) throw Error('Missing event');
    const event = { ...current, eventType: isWorldLink ? 'world_bloom' : current.eventType === 'world_bloom' ? 'marathon' : current.eventType };
    const masters = Object.fromEntries(MASTERS.map((name, i) => [name, tables[i]]));
    for (const name of ['eventDeckBonuses', 'eventCards', 'eventCardBonusLimits']) masters[name] = masters[name].filter(row => row.eventId === event.id);
    const cardDetails = { ...collection.cardDetails };
    for (const id of collection.ownedCardIds || []) cardDetails[id] = { ...cardDetails[id], ...readJsonStorage(`ebc_card_stats_${id}`, {}) };
    const owned = new Set((collection.ownedCardIds || []).map(String));
    return { cards: allCards.filter(card => owned.has(String(card.id))).map(card => ({ ...card, characterId: getCardCharacterId(card) || card.characterId })), collection: { ...collection, cardDetails },
        event, masters, chart, rules, eventRate: 100, settings: recommendationSettings(areaSettings),
        eventControls: recommendationControls(eventOverride, isWorldLink), supportBonus: normalizeRecommendationSupportBonus(supportBonus) };
}
