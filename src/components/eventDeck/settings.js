// Adapted from sekai-statics/src/features/eventDeck/settings.js for the calculator.
import { characterMapping } from './characterMapping.js';

// Personal event-deck inputs have their own storage and neutral defaults. Never
// import theory-deck preferences or fill unknown values from attainable maxima.
export const EVENT_DECK_SETTINGS_STORAGE_KEY = 'sekai-event-deck-settings-v1';
export const DEFAULT_EVENT_DECK_SUPPORT_BONUS = 300;
export const EVENT_DECK_SUPPORT_THEORY = 465;
export const DEFAULT_EVENT_DECK_SETTINGS = Object.freeze({ characterArea: 0, unitArea: 0, attributeArea: 0,
    characterRank: 50, gateLevel: 0, titlePower: 0, commonBonus: null, multiUnitBonus: 0,
    externalSkill: 200, externalPower: 300000, feverDelayMs: 200, useStoredAreas: true, supportBonus: DEFAULT_EVENT_DECK_SUPPORT_BONUS });
export const EVENT_DECK_UNITS = ['vs', 'leoneed', 'mmj', 'vbs', 'wxs', 'niigo'];
export const EVENT_DECK_ORIGINAL_UNITS = EVENT_DECK_UNITS.slice(1);
export const EVENT_DECK_ATTRIBUTES = ['cool', 'pure', 'mysterious', 'happy', 'cute'];
// Event modes are separate from real attributes/units used by area inputs.
// 'memories' (총집편) gives every attribute the attribute bonus and the chosen
// unit's members the full character+attribute bonus. Its VS unit is pure VS.
export const EVENT_DECK_EVENT_ATTRIBUTES = [...EVENT_DECK_ATTRIBUTES, 'wl', 'memories'];
export const EVENT_DECK_EVENT_UNITS = [...EVENT_DECK_ORIGINAL_UNITS, 'vs', 'mix'];
const originalUnit = id => EVENT_DECK_UNITS[1 + Math.floor((Number(id) - 1) / 4)];
const finite = (value, fallback) => value !== '' && value != null && Number.isFinite(Number(value)) ? Number(value) : fallback;
export const resolveEventDeckSupportBonus = value => Math.max(0, Math.min(EVENT_DECK_SUPPORT_THEORY, finite(value, DEFAULT_EVENT_DECK_SUPPORT_BONUS)));
export function resolveEventDeckControls(input = {}) {
    const id = value => Number.isInteger(Number(value)) && Number(value) >= 1 && Number(value) <= 26 ? String(Number(value)) : '';
    const leaderCharacterId = id(input?.leaderCharacterId), sub = id(input?.subLeaderCharacterId);
    const result = { leaderCharacterId, subLeaderCharacterId: sub === leaderCharacterId ? '' : sub,
        eventAttribute: EVENT_DECK_EVENT_ATTRIBUTES.includes(input?.eventAttribute) ? input.eventAttribute : '',
        eventUnit: EVENT_DECK_EVENT_UNITS.includes(input?.eventUnit) ? input.eventUnit : '' };
    if (result.eventUnit === 'mix') {
        const characters = {};
        for (const [key, unit] of Object.entries(input?.eventCharacters || {})) {
            const character = id(key);
            if (result.eventAttribute === 'wl' && Number(character) > 20) continue;
            if (character && EVENT_DECK_UNITS.includes(unit)) characters[character] = Number(character) <= 20 ? originalUnit(character) : unit;
        }
        const requestedOrder = Array.isArray(input?.eventCharacterOrder) ? input.eventCharacterOrder.map(id) : [];
        const order = [...new Set([...requestedOrder, ...Object.keys(characters)])].filter(key => characters[key]).slice(-5);
        result.eventCharacters = Object.fromEntries(order.map(key => [key, characters[key]]));
        result.eventCharacterOrder = order;
    }
    return result;
}
export function changeEventDeckUnit(input, eventUnit) {
    return { ...input, eventUnit, ...(eventUnit === 'mix' ? {} : { eventCharacters: {}, eventCharacterOrder: [] }) };
}
export function changeEventDeckAttribute(input, eventAttribute) {
    const next = { ...input, eventAttribute };
    // The VS unit only exists for 총집편; other explicit modes drop it.
    if (eventAttribute && eventAttribute !== 'memories' && next.eventUnit === 'vs') next.eventUnit = '';
    return { ...input, ...resolveEventDeckControls(next) };
}
export function toggleEventDeckCharacter(input, characterId) {
    const controls = resolveEventDeckControls({ ...input, eventUnit: 'mix' }), key = String(characterId);
    if (!Number.isInteger(Number(key)) || Number(key) < 1 || Number(key) > 26) return input;
    if (controls.eventAttribute === 'wl' && Number(key) > 20) return input;
    const characters = { ...controls.eventCharacters }, order = controls.eventCharacterOrder.filter(id => id !== key);
    if (characters[key]) delete characters[key];
    else {
        if (order.length >= 5) delete characters[order.shift()];
        characters[key] = Number(key) <= 20 ? originalUnit(key) : 'leoneed';
        order.push(key);
    }
    return { ...input, eventUnit: 'mix', eventCharacters: characters, eventCharacterOrder: order };
}
export function resolveEventDeckSettings(input = {}) {
    const source = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
    const result = { ...DEFAULT_EVENT_DECK_SETTINGS };
    for (const key of Object.keys(result)) {
        if (key === 'useStoredAreas') result[key] = typeof source[key] === 'boolean' ? source[key] : result[key];
        else if (key === 'commonBonus') result[key] = finite(source[key], null);
        else if (key === 'supportBonus') result[key] = resolveEventDeckSupportBonus(source[key]);
        else result[key] = Math.max(0, finite(source[key], result[key]));
    }
    const characterIds = Array.from({ length: 26 }, (_, i) => String(i + 1));
    const areaKeys = ['multiUnit', ...EVENT_DECK_UNITS.map(unit => `unit:${unit}`),
        ...EVENT_DECK_ATTRIBUTES.map(attr => `attribute:${attr}`), ...characterIds.map(id => `character:${id}`)];
    for (const [field, keys] of [['areaOverrides', areaKeys], ['gateLevels', EVENT_DECK_UNITS],
        ['characterRanks', characterIds], ['nuiOverrides', characterIds]]) {
        result[field] = {};
        for (const key of keys) {
            const value = finite(source[field]?.[key], null);
            if (value !== null && value >= 0) result[field][key] = value;
        }
    }
    return result;
}
// In-game character totals already contain the common item's unconditional
// effect. Its recorded multi-unit value identifies that included amount; a
// manual extra-unit edit must not alter how an older screenshot is decoded.
const recordedCommonBonus = (settings, effects) => finite(settings.useStoredAreas ? effects?.multiUnit : undefined, finite(settings.commonBonus, 0));
export const eventDeckCommonBonus = (settings, effects) => eventDeckAreaValue(settings, effects, 'multiUnit');
export function eventDeckAreaValue(settings, effects, key) {
    if (key === 'multiUnit') return finite(settings.areaOverrides?.multiUnit,
        finite(settings.commonBonus, finite(settings.useStoredAreas ? effects?.multiUnit : undefined, settings.multiUnitBonus)));
    const base = key === 'multiUnit' ? settings.multiUnitBonus : key.startsWith('unit:') ? settings.unitArea
        : key.startsWith('attribute:') ? settings.attributeArea : settings.characterArea;
    const manual = finite(settings.areaOverrides?.[key], null);
    if (manual !== null) return manual;
    const recorded = finite(settings.useStoredAreas ? effects?.[key] : undefined, null);
    if (recorded === null) return base;
    return key.startsWith('character:') ? Math.max(0, +(recorded - recordedCommonBonus(settings, effects)).toFixed(6)) : recorded;
}
export const eventDeckRank = (settings, id) => finite(settings.characterRanks?.[id], settings.characterRank);
export const eventDeckGate = (settings, unit) => finite(settings.gateLevels?.[unit], settings.gateLevel);
export const eventDeckNui = (settings, nui, id) => finite(settings.nuiOverrides?.[id], finite(nui?.[id], 0));

// Import only replaces fields that were actually read/reviewed. Other manual
// area values, ranks, gates and furniture choices survive a partial capture.
export function applyImportedEventAreas(overrides, keys) {
    const areaOverrides = { ...overrides.areaOverrides };
    for (const key of keys) delete areaOverrides[key];
    const next = { ...overrides, useStoredAreas: true, areaOverrides };
    if (keys.includes('multiUnit')) delete next.commonBonus;
    return next;
}
export function batchEventDeckAreas(overrides, draft) {
    const areaOverrides = { ...overrides.areaOverrides }, gateLevels = {}, characterRanks = {}, nuiOverrides = {};
    for (const unit of EVENT_DECK_UNITS) { areaOverrides[`unit:${unit}`] = draft.unitArea; gateLevels[unit] = draft.gateLevel; }
    for (const attr of EVENT_DECK_ATTRIBUTES) areaOverrides[`attribute:${attr}`] = draft.attributeArea;
    for (let id = 1; id <= 26; id++) {
        areaOverrides[`character:${id}`] = draft.characterArea; characterRanks[id] = draft.characterRank;
        if (draft.characterNui !== '') nuiOverrides[id] = draft.characterNui;
    }
    const { characterNui: _nui, ...defaults } = draft;
    return { ...overrides, ...defaults, areaOverrides, gateLevels, characterRanks, nuiOverrides };
}
export const cardCharacterId = card => Number(card?.characterId ?? characterMapping[card?.character]?.id);
export function missingEventDeckInputs({ collection = {}, overrides = {}, areaEffects = {}, ownedNuiEntries = [], characterRanks = {} } = {}) {
    const entered = value => ['number', 'string'].includes(typeof value) && value !== '' && Number.isFinite(Number(value)) && Number(value) >= 0;
    const hasEntries = values => Object.values(values || {}).some(entered);
    const settings = resolveEventDeckSettings(overrides);
    const owned = new Set((collection.ownedCardIds || []).map(String));
    const cards = (collection.importedCardIds || []).some(id => owned.has(String(id)));
    const area = (overrides.useStoredAreas !== false && hasEntries(areaEffects)) || hasEntries(settings.areaOverrides)
        || ['characterArea', 'unitArea', 'attributeArea', 'commonBonus', 'multiUnitBonus'].some(key => entered(overrides[key]));
    const gate = entered(overrides.gateLevel) || hasEntries(settings.gateLevels);
    const nui = ownedNuiEntries.length > 0 || hasEntries(settings.nuiOverrides);
    const rank = entered(overrides.characterRank) || hasEntries(settings.characterRanks) || hasEntries(characterRanks);
    return [[cards, '카드 정보'], [area, '에어리어'], [gate, '게이트'], [nui, '누이(마셐가구)'], [rank, '캐랭']]
        .filter(([known]) => !known).map(([, label]) => label);
}
const releaseAt = card => {
    if (card.releasedAt) return Number(card.releasedAt) || Date.parse(card.releasedAt);
    const parts = String(card.available_from || '').match(/\d+/g);
    return parts?.length >= 3 ? Date.UTC(+parts[0], +parts[1] - 1, +parts[2]) - 9 * 3600000 : 0;
};
export function ownedEventCards(cards, collection, now = Date.now()) {
    const owned = new Set((collection?.ownedCardIds || []).map(String));
    return cards.filter(card => owned.has(String(card.id)) && cardCharacterId(card) > 0
        && !card.isPreemptive && !card.isManual && releaseAt(card) <= now);
}
