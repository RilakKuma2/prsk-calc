import { API_BASE_URL, SUITE_ASSET_BASE_URL, joinUrl } from '../config/env';
import { getSelectedServer, getServerConfig } from '../config/servers';
import { getBannerRevealTime } from './eventTiming';
import { localizedLabel } from './uiText';

export const EVENT_ATTRS = [
    localizedLabel({ key: 'cool', file: 'cool.webp', color: 'bg-blue-50 border-blue-200' }, '쿨'),
    localizedLabel({ key: 'pure', file: 'pure.webp', color: 'bg-green-50 border-green-200' }, '퓨어'),
    localizedLabel({ key: 'mysterious', file: 'mysterious.webp', color: 'bg-purple-50 border-purple-200' }, '미스'),
    localizedLabel({ key: 'happy', file: 'happy.webp', color: 'bg-orange-50 border-orange-200' }, '해피'),
    localizedLabel({ key: 'cute', file: 'cute.webp', color: 'bg-pink-50 border-pink-200' }, '큐트'),
    { key: 'wl', label: 'WL' },
    // 총집편: every attribute gets the attribute bonus, the unit's members get 75%.
    localizedLabel({ key: 'memories' }, '총집편'),
];
// Event-only modes that are not real card attributes.
export const EVENT_MODE_ATTRS = ['wl', 'memories'];
// 총집편's VS unit (pure VS cards only); regular unit events keep EVENT_UNITS.
export const MEMORIES_VS_UNIT = { key: 'none', label: 'VS', file: 'Virtualsingerlogo.webp' };
export const isMemoriesBonusRows = (rows = []) => new Set(rows.filter(row => row.cardAttr && !row.gameCharacterUnitId)
    .map(row => row.cardAttr)).size >= 5;

export const EVENT_UNITS = [
    { key: 'light_sound', label: 'L/n', file: 'Lnlogo.webp', chars: [1, 2, 3, 4] },
    { key: 'idol', label: 'MMJ', file: 'MMJlogo.webp', chars: [5, 6, 7, 8] },
    { key: 'street', label: 'VBS', file: 'VBSlogo.webp', chars: [9, 10, 11, 12] },
    { key: 'theme_park', label: 'WxS', file: 'WxSlogo.webp', chars: [13, 14, 15, 16] },
    localizedLabel({ key: 'school_refusal', file: '25jilogo.webp', chars: [17, 18, 19, 20] }, '25시'),
];

export const ORIGINAL_CHAR_UNIT = {
    1: 'light_sound', 2: 'light_sound', 3: 'light_sound', 4: 'light_sound',
    5: 'idol', 6: 'idol', 7: 'idol', 8: 'idol',
    9: 'street', 10: 'street', 11: 'street', 12: 'street',
    13: 'theme_park', 14: 'theme_park', 15: 'theme_park', 16: 'theme_park',
    17: 'school_refusal', 18: 'school_refusal', 19: 'school_refusal', 20: 'school_refusal',
};

export const VS_CHAR_IDS = [21, 22, 23, 24, 25, 26];
export const EVENT_ASSET_BASE = SUITE_ASSET_BASE_URL;
export const EVENT_API_URL = joinUrl(API_BASE_URL, 'api/events');
export const CARD_API_URL = joinUrl(API_BASE_URL, 'api/cards');
export const DEFAULT_AUTO_EVENT_OVERRIDE = { attr: '', unit: '', isMix: false, eventCardIds: [] };

export let autoEventOverrideCache = null;
const eventOverrideCaches = new Map();
const eventOverridePromises = new Map();
const eventOverrideExpires = new Map();
const AUTO_EVENT_CACHE_MS = 5 * 60 * 1000;
const cachedOverride = (server, now = Date.now()) => {
    if (now >= (eventOverrideExpires.get(server) || 0)) {
        eventOverrideCaches.delete(server);
        if (server === getSelectedServer()) autoEventOverrideCache = null;
    }
    return eventOverrideCaches.get(server) || null;
};
export const getAutoEventOverrideCache = () => cachedOverride(getSelectedServer());

export const selectCurrentOrLatestEvent = (events, now = Date.now()) => {
    // Automatic event settings switch at 15:00 KST/JST the previous calendar day.
    const eligible = (Array.isArray(events) ? events : []).filter(event => event && event.eventType !== 'chapter'
        && Number(event.startAt) > 0 && getBannerRevealTime(event.startAt) <= now);
    return eligible
        .slice()
        .sort((a, b) => (b.startAt || 0) - (a.startAt || 0) || (b.id || 0) - (a.id || 0))[0];
};

export const getCurrentEventBonusRows = (eventBonuses, currentEvent) => {
    if (!currentEvent) return [];
    return eventBonuses.filter(row => row.eventId === currentEvent.id);
};

export const getEventUnitFromEvent = (event) => (
    EVENT_UNITS.some(unit => unit.key === event?.unit) ? event.unit : ''
);

export const getCardAttr = (card) => card?.cardAttr || card?.attr || card?.attribute || '';

export const getCardRarity = (card) => {
    if (!card) return 0;
    if (card.cardRarityType === 'rarity_birthday') return 5;
    if (card.cardRarityType) return Number(String(card.cardRarityType).replace('rarity_', '')) || 0;
    return Number(card.rarity) || 0;
};

export const inferEventAttrFromCards = (event, cards = []) => {
    const eventCardIds = new Set((event?.eventCards || []).map(card => Number(card?.id ?? card)));
    if (eventCardIds.size === 0) return '';

    const eventCards = cards.filter(card => eventCardIds.has(Number(card.id)));
    const highRarityCards = eventCards.filter(card => getCardRarity(card) >= 3);
    const attrCards = highRarityCards.length > 0 ? highRarityCards : eventCards;
    const counts = attrCards.reduce((acc, card) => {
        const attr = getCardAttr(card);
        if (attr) acc[attr] = (acc[attr] || 0) + 1;
        return acc;
    }, {});

    return Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
};

export const inferCurrentEventOverride = (events, eventBonuses, gameCharacterUnits, cards = []) => {
    const currentEvent = selectCurrentOrLatestEvent(events);
    if (!currentEvent) return { attr: '', unit: '', isMix: false };

    const gameCharacterUnitById = new Map(gameCharacterUnits.map(unit => [unit.id, unit]));
    const rows = getCurrentEventBonusRows(eventBonuses, currentEvent);
    const fallbackUnit = getEventUnitFromEvent(currentEvent);
    const isMemories = currentEvent.eventType !== 'world_bloom' && isMemoriesBonusRows(rows);
    const attr = currentEvent.eventType === 'world_bloom'
        ? 'wl'
        : isMemories ? 'memories' : (rows.find(row => row.cardAttr)?.cardAttr || inferEventAttrFromCards(currentEvent, cards));
    const characterUnits = rows
        .map(row => gameCharacterUnitById.get(row.gameCharacterUnitId))
        .filter(Boolean);
    const originalUnits = new Set(
        characterUnits
            .map(unit => ORIGINAL_CHAR_UNIT[unit.gameCharacterId])
            .filter(Boolean)
    );
    const virtualSingerUnits = new Set(
        characterUnits
            .filter(unit => unit.gameCharacterId >= 21 && EVENT_UNITS.some(eventUnit => eventUnit.key === unit.unit))
            .map(unit => unit.unit)
    );
    const pureVirtualSinger = isMemories && originalUnits.size === 0 && characterUnits.length > 0
        && characterUnits.every(unit => unit.gameCharacterId >= 21 && unit.unit === 'piapro');
    const unit = originalUnits.size === 1
        ? [...originalUnits][0]
        : pureVirtualSinger ? MEMORIES_VS_UNIT.key
        : (originalUnits.size === 0 && virtualSingerUnits.size === 1 ? [...virtualSingerUnits][0] : '');

    const eventCardIds = (currentEvent?.eventCards || []).map(card => Number(card?.id ?? card));

    // Build characters map: charId -> unit key (for mixed events / VS chars)
    // This lets checkCardBonus know which unit each character participates as
    const characters = {};
    characterUnits.forEach(unitInfo => {
        const charId = unitInfo.gameCharacterId;
        const unitKey = ORIGINAL_CHAR_UNIT[charId] || (
            (unitInfo.unit === 'none' || EVENT_UNITS.some(u => u.key === unitInfo.unit)) ? unitInfo.unit : null
        );
        if (charId && unitKey) {
            characters[charId] = unitKey;
        }
    });

    return {
        eventId: currentEvent.id,
        attr,
        unit: unit || fallbackUnit,
        isMix: !unit && !fallbackUnit && characterUnits.length > 0,
        eventCardIds,
        characters: Object.keys(characters).length > 0 ? characters : null,
    };
};

export const loadAutoEventOverride = async () => {
    const server = getSelectedServer();
    const { eventsUrl, suiteBase, cardsUrl } = getServerConfig(server);
    const cached = cachedOverride(server);
    if (cached) return cached;
    if (!eventOverridePromises.has(server)) {
        let sourceEvents = [];
        const promise = Promise.all([
            fetch(eventsUrl, { cache: 'no-store' }).then(res => res.json()),
            fetch(`${suiteBase}/eventDeckBonuses.json`).then(res => res.json()),
            fetch(`${suiteBase}/gameCharacterUnits.json`).then(res => res.json()),
        ]).then(([events, eventBonuses, gameCharacterUnits]) => {
            sourceEvents = events;
            const currentEvent = selectCurrentOrLatestEvent(events);
            if (getCurrentEventBonusRows(eventBonuses, currentEvent).length > 0) {
                return inferCurrentEventOverride(events, eventBonuses, gameCharacterUnits);
            }
            return fetch(cardsUrl, { cache: 'no-store' })
                .then(res => res.json())
                .then(cards => {
                    return inferCurrentEventOverride(events, eventBonuses, gameCharacterUnits, cards);
                });
        }).then(value => {
            eventOverrideCaches.set(server, value);
            const now = Date.now();
            const next = sourceEvents
                .filter(event => event?.eventType !== 'chapter')
                .map(event => getBannerRevealTime(event?.startAt))
                .filter(at => at > now);
            eventOverrideExpires.set(server, Math.min(now + AUTO_EVENT_CACHE_MS, ...next));
            if (server === getSelectedServer()) autoEventOverrideCache = value;
            return value;
        }).finally(() => {
            if (eventOverridePromises.get(server) === promise) eventOverridePromises.delete(server);
        });
        eventOverridePromises.set(server, promise);
    }
    return eventOverridePromises.get(server);
};

// Refresh only while an automatic-event UI is open, including a suspended tab's return.
export function watchAutoEventOverride(onValue, onError) {
    let stopped = false;
    let timer;
    let previous = '';
    let pending = false;
    const refresh = async () => {
        if (stopped || pending) return;
        pending = true;
        window.clearTimeout(timer);
        let delay = 10000;
        try {
            const value = await loadAutoEventOverride();
            if (stopped) return;
            const serialized = JSON.stringify(value);
            if (serialized !== previous) {
                previous = serialized;
                onValue(value);
            }
            delay = Math.max(1, (eventOverrideExpires.get(getSelectedServer()) || Date.now() + AUTO_EVENT_CACHE_MS) - Date.now());
        } catch (error) {
            if (!stopped) onError?.(error);
        } finally {
            pending = false;
            if (!stopped) {
                timer = window.setTimeout(() => {
                    if (document.visibilityState !== 'hidden') refresh();
                }, delay);
            }
        }
    };
    const resume = () => { if (document.visibilityState !== 'hidden') refresh(); };
    refresh();
    window.addEventListener('focus', resume);
    document.addEventListener('visibilitychange', resume);
    return () => {
        stopped = true;
        window.clearTimeout(timer);
        window.removeEventListener('focus', resume);
        document.removeEventListener('visibilitychange', resume);
    };
}
