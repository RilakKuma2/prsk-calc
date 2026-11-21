import { readJsonStorage, readStorageItem, writeJsonStorage, writeStorageItem } from './safeStorage';
import { uiText } from './uiText';

export const AREA_EFFECTS_KEY = 'sekai-game-area-effects-v1';
export const SIMULATOR_AREA_EDITED = 'calc-simulator-area-edited';
export const SIMULATOR_AREA_OPENED = 'calc-simulator-area-opened';
export const AREA_UNIT_KEYS = { vs: 'none', leoneed: 'light_sound', mmj: 'idol', vbs: 'street', wxs: 'theme_park', niigo: 'school_refusal' };
const round = value => Math.round(value * 100) / 100;

// Character inputs are the totals displayed by the game, including the common
// item's unconditional effect. Only move them by the change in that effect.
export function changeMixedArea(settings, value) {
    const delta = (Number(value) || 0) - (Number(settings.multiUnit) || 0);
    return { ...settings, multiUnit: value, characters: Object.fromEntries(Object.entries(settings.characters || {}).map(([id, character]) =>
        [id, character.area == null || character.area === '' ? { ...character } : { ...character, area: round(Math.max(0, (Number(character.area) || 0) + delta)) }])) };
}

export function projectAreaEffects(settings, effects) {
    let next = Object.hasOwn(effects, 'multiUnit') ? changeMixedArea(settings, effects.multiUnit) : settings;
    next = { ...next, units: { ...next.units }, attrs: { ...next.attrs }, characters: { ...next.characters } };
    for (const [key, percent] of Object.entries(effects)) {
        if (!Number.isFinite(percent)) continue;
        const [kind, id] = key.split(':');
        if (kind === 'unit' && AREA_UNIT_KEYS[id]) next.units[AREA_UNIT_KEYS[id]] = percent;
        else if (kind === 'attribute') next.attrs[id] = percent;
        // An imported character total already includes multiUnit. Assign after
        // shifting existing totals so full or repeated imports never compound it.
        else if (kind === 'character') next.characters[id] = { ...next.characters[id], area: percent };
    }
    return next;
}

export function simulatorAreaEffects(settings) {
    const effects = { multiUnit: Number(settings.multiUnit) || 0 };
    for (const [id, key] of Object.entries(AREA_UNIT_KEYS)) effects[`unit:${id}`] = settings.units?.[key];
    for (const [id, percent] of Object.entries(settings.attrs || {})) effects[`attribute:${id}`] = percent;
    for (const [id, character] of Object.entries(settings.characters || {})) effects[`character:${id}`] = character.area;
    return Object.fromEntries(Object.entries(effects).filter(([, value]) => value !== '' && Number.isFinite(Number(value))).map(([key, value]) => [key, Number(value)]));
}

export function storeSimulatorAreaEdits(settings, keys) {
    const effects = simulatorAreaEffects(settings), old = readJsonStorage(AREA_EFFECTS_KEY, { schemaVersion: 1, effects: {} });
    const next = { schemaVersion: 1, effects: { ...old.effects } };
    const fields = Object.fromEntries((keys || Object.keys(effects)).filter(key => Object.hasOwn(effects, key)).map(key => [key, effects[key]]));
    if (Object.hasOwn(fields, 'multiUnit')) {
        for (const key of Object.keys(next.effects)) if (key.startsWith('character:') && Object.hasOwn(effects, key)) next.effects[key] = effects[key];
    }
    Object.assign(next.effects, fields);
    if (JSON.stringify(next) === JSON.stringify(old)) return;
    if (!writeJsonStorage(AREA_EFFECTS_KEY, next)) throw Error(uiText(uiText('에어리어 수치를 저장하지 못했어요.')));
    writeStorageItem(`${AREA_EFFECTS_KEY}:dirty`, '1');
    window.dispatchEvent(new CustomEvent(SIMULATOR_AREA_EDITED));
}

// A default 50+ rank is still an assumption; remember explicit entry/import
// separately so entering the same value also clears the input reminder.
export function markSimulatorRanksEntered(preset) {
    if (!writeStorageItem(`ebc_rank_entered_${preset}`, '1')) throw Error(uiText(uiText('캐랭 입력 여부를 저장하지 못했어요.')));
}
export function simulatorRanksEntered(settings, preset, defaultRank = 51) {
    return readStorageItem(`ebc_rank_entered_${preset}`) === '1' || Object.values(settings.characters || {}).some(character =>
        character.rank !== '' && character.rank != null && Number.isFinite(Number(character.rank)) && Number(character.rank) !== defaultRank);
}
