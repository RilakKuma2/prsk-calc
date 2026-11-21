// Adapted from sekai-statics/src/features/eventDeck/eventSettings.js for the calculator.
import { resolveEventDeckControls } from './settings.js';

const MASTER_UNITS = { light_sound: 'leoneed', idol: 'mmj', street: 'vbs', theme_park: 'wxs', school_refusal: 'niigo', piapro: 'vs' };
const ORIGINAL_UNITS = ['leoneed', 'mmj', 'vbs', 'wxs', 'niigo'];
// 총집편 events (eventType marathon) list attribute-only rows for all five
// attributes plus attribute×member rows: 25% for any card, 75% for members.
const MEMORIES_RATES = { attribute: 25, combined: 75 };
const isMemoriesRows = rows => new Set(rows.filter(row => row.cardAttr && !row.gameCharacterUnitId).map(row => row.cardAttr)).size >= 5;
const maxRate = (rows, fallback) => rows.length ? Math.max(...rows.map(row => Number(row.bonusRate) || 0)) : fallback;

// Retain upcoming events in the supplied data; chapters have no standalone
// event bonus tables and are represented by their parent WL event instead.
export function eventDeckEventChoices(events, current) {
    const byId = new Map((Array.isArray(events) ? events : []).filter(event => event?.id && event.eventType !== 'chapter')
        .map(event => [Number(event.id), event]));
    if (current?.id) byId.set(Number(current.id), { ...byId.get(Number(current.id)), ...current });
    return [...byId.values()].sort((a, b) => Number(b.startAt || 0) - Number(a.startAt || 0) || Number(b.id) - Number(a.id));
}

export function changeRecommendedEvent(overrides) {
    return { ...overrides, eventAttribute: '', eventUnit: '', eventCharacters: {}, eventCharacterOrder: [] };
}

// Manual event choices change bonus eligibility, never the owned-card candidate
// pool. Auto keeps the live event's exact character/subunit rows and pickups.
export function eventDeckEventContext(event, masters = {}, supplied = {}) {
    const controls = resolveEventDeckControls(supplied);
    const rows = (masters.eventDeckBonuses || []).filter(row => row.eventId === event.id);
    const unitsById = new Map((masters.gameCharacterUnits || []).map(row => [row.id, row]));
    const actualAttribute = event.eventType === 'world_bloom' ? 'wl' : isMemoriesRows(rows) ? 'memories'
        : rows.find(row => row.cardAttr)?.cardAttr || '';
    const participants = rows.map(row => unitsById.get(row.gameCharacterUnitId)).filter(Boolean);
    const units = new Set(participants.map(row => row.gameCharacterId <= 20
        ? ORIGINAL_UNITS[Math.floor((row.gameCharacterId - 1) / 4)] : MASTER_UNITS[row.unit]).filter(Boolean));
    const actualUnit = MASTER_UNITS[event.unit] || (units.size === 1 ? [...units][0] : units.size > 1 ? 'mix' : '');
    const actualCharacters = Object.fromEntries(participants.map(row => [row.gameCharacterId,
        row.gameCharacterId <= 20 ? ORIGINAL_UNITS[Math.floor((row.gameCharacterId - 1) / 4)] : MASTER_UNITS[row.unit] || 'vs']));
    const attribute = controls.eventAttribute || actualAttribute, isMemories = attribute === 'memories';
    // A manual VS unit is only meaningful for 총집편 (pure VS members).
    const eventUnit = controls.eventUnit === 'vs' && !isMemories ? '' : controls.eventUnit;
    const selectedCharacters = eventUnit === 'mix' ? Object.fromEntries(Object.entries(controls.eventCharacters || {})
        .filter(([id]) => attribute !== 'wl' || Number(id) <= 20)) : {};
    const characters = Object.keys(selectedCharacters).length ? selectedCharacters : null;
    const sameCharacters = !characters || (Object.keys(characters).length === Object.keys(actualCharacters).length
        && Object.entries(characters).every(([id, unit]) => actualCharacters[id] === unit));
    const ownMemoriesRates = isMemories && actualAttribute === 'memories';
    const attributeRate = isMemories && !ownMemoriesRates ? MEMORIES_RATES.attribute
        : maxRate(rows.filter(row => row.cardAttr && !row.gameCharacterUnitId), 25);
    const combinedRate = isMemories && !ownMemoriesRates ? MEMORIES_RATES.combined : undefined;
    const memberRate = isMemories ? (combinedRate ?? maxRate(rows.filter(row => row.cardAttr && row.gameCharacterUnitId), MEMORIES_RATES.combined)) - attributeRate
        : maxRate(rows.filter(row => row.gameCharacterUnitId && !row.cardAttr), 25);
    // Switching a regular event to 총집편 keeps its single unit (VS included).
    const fallbackUnit = attribute === 'wl' && actualAttribute !== 'wl' && ORIGINAL_UNITS.includes(actualUnit)
        || isMemories && actualAttribute !== 'memories' && (ORIGINAL_UNITS.includes(actualUnit) || actualUnit === 'vs') ? actualUnit : '';
    return { rows, unitsById, actualAttribute, actualUnit, attribute, isWorldLink: attribute === 'wl', isMemories, characters,
        unit: eventUnit === 'mix' ? '' : eventUnit || fallbackUnit,
        attributeOverride: isMemories ? '' : controls.eventAttribute,
        attributeRate, memberRate, combinedRate: combinedRate ?? maxRate(rows.filter(row => row.cardAttr && row.gameCharacterUnitId), attributeRate + memberRate),
        useCurrentPickups: (!controls.eventAttribute || controls.eventAttribute === actualAttribute)
            && (!eventUnit || eventUnit === actualUnit) && sameCharacters };
}
