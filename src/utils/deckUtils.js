/**
 * Deck calculation utility functions
 * Shared between DeckTab, PowerTab, and other components
 */
import { getCardCharacterId } from './supportCardUtils';
import { numberOrDefault } from './numbers';

/**
 * Calculate raw internal value (effective skill value before flooring)
 * Formula: Leader + (M2 + M3 + M4 + M5) * 0.2
 * @param {Object} deck - Deck object with skill properties
 * @returns {number} Raw internal value
 */
export const calculateRawInternalValue = (deck) => {
    const leader = numberOrDefault(deck?.skillLeader, 120);
    const m2 = numberOrDefault(deck?.skillMember2, 100);
    const m3 = numberOrDefault(deck?.skillMember3, 100);
    const m4 = numberOrDefault(deck?.skillMember4, 100);
    const m5 = numberOrDefault(deck?.skillMember5, 100);
    return leader + (m2 + m3 + m4 + m5) * 0.2;
};

/**
 * Calculate internal value floored to nearest 10
 * @param {Object} deck - Deck object with skill properties
 * @returns {number} Internal value floored to 10
 */
export const calculateInternalValue = (deck) => {
    return Math.floor(calculateRawInternalValue(deck) / 10) * 10;
};

/**
 * Get deck value with empty string check
 * @param {Object} deck - Deck object
 * @param {string} key - Property key
 * @param {*} fallback - Fallback value if empty
 * @returns {*} Value or fallback
 */
export const getDeckValue = (deck, key, fallback) => {
    const val = deck?.[key];
    if (val === undefined || val === null || val === '') {
        return fallback;
    }
    return val;
};

/**
 * Calculate the sum of all skills in a deck
 * @param {Object} deck - Deck object with skill properties
 * @returns {number} Sum of all skills
 */
export const calculateSkillSum = (deck) => {
    const leader = numberOrDefault(deck?.skillLeader, 120);
    const m2 = numberOrDefault(deck?.skillMember2, 100);
    const m3 = numberOrDefault(deck?.skillMember3, 100);
    const m4 = numberOrDefault(deck?.skillMember4, 100);
    const m5 = numberOrDefault(deck?.skillMember5, 100);
    return leader + m2 + m3 + m4 + m5;
};

/**
 * Calculate skill level values based on card's skill_effect string
 * @param {Object} card - Card object
 * @param {boolean} isTraining - Is card awakened/trained
 * @param {number} charRank - Character rank (default 0)
 * @returns {number[]} Array of skill values at [Lv0(dummy), Lv1, Lv2, Lv3, Lv4]
 */
export const computeLevelsFromSkillEffect = (card, isTraining, charRank = 0, unitBonus = 0) => {
    const effect = card?.skill_effect;
    if (!effect) return [0, 100, 105, 110, 120];

    const rarityNum = Number(card.cardRarityType?.replace('rarity_', '') || card.rarity || 4);
    const isBirthday = card.type === 'Birthday' || card.type === 'Anniversary' ||
        card.rarity === 'birthday' || card.cardRarityType === 'rarity_birthday';

    let scoreDiff = 0;
    if (isBirthday) scoreDiff = 20;
    else if (rarityNum === 3) scoreDiff = 40;
    else if (rarityNum === 2) scoreDiff = 70;
    else if (rarityNum <= 1) scoreDiff = 80;

    const calc = (arr) => {
        const r = [0];
        arr.forEach(v => r.push(Math.max(0, parseInt(v) - scoreDiff)));
        return r;
    };

    if (effect === '퍼스업') return calc(['110', '115', '120', '130']);
    if (effect === '스업') return calc(['100', '105', '110', '120']);
    if (effect === '힐' || effect === '힐카') return calc(['80', '85', '90', '100']);
    if (effect === '판강') return calc(['80', '85', '90', '100']);
    if (effect === '페스(판정)' || effect === '페스') return calc(['120', '125', '130', '140']);
    if (effect === '페스(라이프)') return calc(['120', '125', '130', '140']);
    
    if (effect === '버싱한정') {
        const base = calc(['80', '85', '90', '100']);
        return [0, base[1] + unitBonus, base[2] + unitBonus, base[3] + unitBonus, base[4] + unitBonus];
    }

    if (effect === '블페') {
        if (isTraining) {
            const bonus = Math.floor(charRank / 2);
            return [
                0,
                Math.min(90 + bonus - scoreDiff, 140 - scoreDiff),
                Math.min(95 + bonus - scoreDiff, 145 - scoreDiff),
                Math.min(100 + bonus - scoreDiff, 150 - scoreDiff),
                Math.min(110 + bonus - scoreDiff, 160 - scoreDiff),
            ];
        }
        
        // Before awakening: Check VS via characterId (VS are 21-26)
        const cId = card.characterId;
        if (cId >= 21) {
            return calc(['70', '75', '80', '90']);
        }
        return calc(['60', '65', '70', '80']);
    }

    return calc(['100', '105', '110', '120']);
};

export const charIdToUnit = (cid) => {
    if (cid >= 1  && cid <= 4)  return "light_sound";
    if (cid >= 5  && cid <= 8)  return "idol";
    if (cid >= 9  && cid <= 12) return "street";
    if (cid >= 13 && cid <= 16) return "theme_park";
    if (cid >= 17 && cid <= 20) return "school_refusal";
    return null;
};

export const resolveSupportUnit = (card) => {
    if (!card) return null;
    const UNIT_NAME_TO_KEY = {
        "Leo/need": "light_sound",
        "MORE MORE JUMP！": "idol",
        "Vivid BAD SQUAD": "street",
        "ワンダーランズ×ショウタイム": "theme_park",
        "25時、ナイトコードで。": "school_refusal",
    };
    let su = card?.supportUnit ?? card?.support_unit ?? null;
    if (su && UNIT_NAME_TO_KEY[su]) su = UNIT_NAME_TO_KEY[su];
    
    const cid = getCardCharacterId(card) || card.characterId;
    if (cid >= 21 && (su === null || su === undefined)) {
        su = (card.unit && UNIT_NAME_TO_KEY[card.unit]) || "none";
    }
    
    if (cid >= 21) return su;
    return charIdToUnit(cid) || (card.unit && UNIT_NAME_TO_KEY[card.unit]) || null;
};

export const calculateSlotSkillValues = (slots, charRankMap = {}) => {
    const supportUnits = slots.map(slot => resolveSupportUnit(slot.card));
    
    return slots.map((slot, i) => {
        const card = slot.card || {};
        let unitBonus = 0;
        
        if (card.skill_effect === '버싱한정') {
            const ownUnit = supportUnits[i];
            const otherUnits = supportUnits.filter((_, idx) => idx !== i);
            const sameUnitCount = otherUnits.filter(u => u !== null && u !== undefined && u === ownUnit).length;
            const allSame = sameUnitCount === 4;
            unitBonus = sameUnitCount * 10 + (allSame ? 10 : 0);
        }
        
        const characterId = getCardCharacterId(card) || card.characterId;
        const rank = Number(charRankMap[characterId]);
        const ranges = computeLevelsFromSkillEffect(card, slot.isAwakened !== false, Number.isFinite(rank) ? rank : 0, unitBonus);
        return { ranges, skillValue: ranges[slot.skillLevel || 1] || ranges[1] };
    });
};

export const BLOOM_LEVELS = {
    0: null, // X - no bloom
    1: [60, 120],
    2: [65, 130],
    3: [70, 140],
    4: [80, 150]
};

export const getDeckSkillRanges = (deckData) => {
    const deck = deckData ?? {};
    const { useBloomFes, bloomLevels, loadedBloomFesOriginalMembers, loadedVSBloomFesMembers } = deck;
    const members = [
        ['leader', numberOrDefault(deck.skillLeader, 120)],
        ['member2', numberOrDefault(deck.skillMember2, 100)],
        ['member3', numberOrDefault(deck.skillMember3, 100)],
        ['member4', numberOrDefault(deck.skillMember4, 100)],
        ['member5', numberOrDefault(deck.skillMember5, 100)],
    ];
    const copiedRange = (base, cap, otherSkills) => ({
        min: Math.min(base + Math.floor(Math.min(...otherSkills) * 0.5), cap),
        max: Math.min(base + Math.floor(Math.max(...otherSkills) * 0.5), cap),
    });
    const ranges = members.map(([key, base]) => {
        const bloom = useBloomFes && BLOOM_LEVELS[bloomLevels?.[key]];
        if (bloom) {
            const [bloomBase, cap] = bloom;
            const otherSkills = members.filter(([other]) => other !== key)
                .map(([other, value]) => BLOOM_LEVELS[bloomLevels?.[other]]?.[1] ?? value);
            return copiedRange(bloomBase, cap, otherSkills);
        }
        if (loadedBloomFesOriginalMembers?.[key] && base) {
            const cap = base >= 80 ? 150 : base >= 70 ? 140 : base >= 65 ? 130 : 120;
            const otherSkills = members.filter(([other]) => other !== key).map(([, value]) => value);
            return copiedRange(base, cap, otherSkills);
        }
        const vsBloom = loadedVSBloomFesMembers?.[key];
        const value = vsBloom && base ? Math.min(base + (vsBloom.unitBonus ?? 0), base + 60) : base;
        return { min: value, max: value };
    });
    return { min: ranges.map(range => range.min), max: ranges.map(range => range.max) };
};

export const calculateInternalValueFromDeck = (deck) => {
    const { min: [leader, m2, m3, m4, m5] } = getDeckSkillRanges(deck);
    return Math.floor(leader + (m2 + m3 + m4 + m5) * 0.2);
};
