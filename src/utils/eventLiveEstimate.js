import { EventCalculator, LiveType, EventType } from 'sekai-calculator';
import { calculateScoreRange } from './calculator';
import { coefficientScore } from '../lib/liveScore';
import { getMusicMetaSync } from './dataLoader';
import { EVENT_POINT_MULTIPLIERS, calculateMySekaiEnergyScore } from './autoEnergy';
import { mySekaiTableData, powerColumnThresholds, scoreRowKeys } from '../data/mySekaiTableData';
import { numberOrDefault } from './numbers';
import { localizedLabel } from './uiText';

export const EVENT_LIVE_SOURCES = [
  localizedLabel({ value: 'lost', songId: 226, difficulty: 'hard', rounds: 18 }, '로앤파'),
  localizedLabel({ value: 'omakase', songId: 572, difficulty: 'master', rounds: 20 }, '오마카세'),
  localizedLabel({ value: 'envy', songId: 74, difficulty: 'expert', rounds: 28 }, '엔비'),
  localizedLabel({ value: 'creation_myth', songId: 186, difficulty: 'master', rounds: 17, auto: true }, '개벽 오토'),
  localizedLabel({ value: 'my_sekai', mySekai: true }, '마이세카'),
];
export const getEventLiveSource = data => EVENT_LIVE_SOURCES.find(row => row.value === data.eventLiveSong) || EVENT_LIVE_SOURCES[0];
export const getEventLiveEnergy = bonus => Number(Object.keys(EVENT_POINT_MULTIPLIERS).find(key => EVENT_POINT_MULTIPLIERS[key] === Number(bonus)) || 0);

export const getEventLiveAutoDeck = data => data.unifiedDecks?.[`deck${data.activeDeckNum || 1}`] ?? data.autoDeck;

function estimateSongPoints(data, source, power, bonus, eventBonus) {
  const meta = getMusicMetaSync(source.songId, source.difficulty);
  if (!meta) return null;
  const totalPower = Math.round(power * 10000);
  const liveType = source.auto ? LiveType.AUTO : LiveType.MULTI;
  let score;
  if (source.auto) {
    const deck = getEventLiveAutoDeck(data);
    const skills = ['skillLeader', 'skillMember2', 'skillMember3', 'skillMember4', 'skillMember5']
      .map((key, index) => numberOrDefault(deck?.[key], index === 0 ? 120 : 100));
    if (meta.skill_score_auto?.length !== 6) return null;
    // Minimum auto score pairs the weakest skills with the strongest windows; the sixth is always the leader.
    const byCoefficient = meta.skill_score_auto.slice(0, 5).map((value, slot) => ({ value, slot }))
      .sort((a, b) => b.value - a.value);
    const weakestFirst = [...skills].sort((a, b) => a - b);
    const order = new Array(5);
    byCoefficient.forEach(({ slot }, index) => { order[slot] = weakestFirst[index]; });
    score = coefficientScore(meta, { power: totalPower, mode: 'auto', skills: [...order, skills[0]] });
  } else {
    const room = Math.max(0, numberOrDefault(data.internalValue, 200));
    const skills = data.isDetailedInput && data.detailedSkills
      ? ['encore', 'member1', 'member2', 'member3', 'member4'].map(key => numberOrDefault(data.detailedSkills[key], 200))
      : Array(5).fill(room);
    const range = calculateScoreRange({ songId: source.songId, difficulty: source.difficulty, musicMeta: meta, totalPower,
      skillLeader: skills[0], skillMember2: skills[1], skillMember3: skills[2], skillMember4: skills[3], skillMember5: skills[4], skillPush: data.skillPush === true }, liveType);
    if (!range) return null;
    score = range.min > 0 ? range.min : range.max;
  }
  return EventCalculator.getEventPoint(liveType, EventType.MARATHON, score, meta.event_rate, eventBonus, Number(bonus));
}

export function calculateEventLiveEstimate(data, bonus) {
  const source = getEventLiveSource(data);
  const power = Math.max(0, numberOrDefault(data.power, 25.5));
  const eventBonus = Math.max(0, numberOrDefault(data.effi, numberOrDefault(data.shopEffi, 250)));
  const energy = getEventLiveEnergy(bonus);
  if (source.mySekai) {
    let column = -1;
    powerColumnThresholds.forEach((threshold, index) => { if (threshold <= power) column = index; });
    const base = column < 0 ? 0 : [...scoreRowKeys].reverse().find(key => mySekaiTableData[key][column] !== null && eventBonus >= mySekaiTableData[key][column]);
    return energy === 0 ? 0 : calculateMySekaiEnergyScore(Number(String(base || 0).replace(/,/g, '')), energy);
  }
  return estimateSongPoints(data, source, power, bonus, eventBonus);
}

export function calculateShopPointsEstimate(data, bonus) {
  const source = getEventLiveSource(data);
  const power = Math.max(0, numberOrDefault(data.power, 25.5));
  const shopBonus = Math.max(0, numberOrDefault(data.shopEffi, numberOrDefault(data.effi, 200)));
  const energy = getEventLiveEnergy(bonus);
  if (source.mySekai) {
    let column = -1;
    powerColumnThresholds.forEach((threshold, index) => { if (threshold <= power) column = index; });
    const base = column < 0 ? 0 : [...scoreRowKeys].reverse().find(key => mySekaiTableData[key][column] !== null && shopBonus >= mySekaiTableData[key][column]);
    const mySekaiEp = energy === 0 ? 0 : calculateMySekaiEnergyScore(Number(String(base || 0).replace(/,/g, '')), energy);
    return Math.floor(mySekaiEp / 10);
  }
  const points = estimateSongPoints(data, source, power, bonus, shopBonus);
  return points === null ? null : Math.floor(points / 10);
}

export function updateEventLiveDeck(previous, field, value) {
  const deckKey = `deck${previous.activeDeckNum || 1}`;
  const deckField = { power: 'totalPower', effi: 'eventBonus', internalValue: 'internalValue' }[field];
  return { ...previous, [field]: value,
    ...(field === 'internalValue' ? { isDetailedInput: false, isManualInternalEdit: true } : {}),
    unifiedDecks: { ...previous.unifiedDecks, [deckKey]: { ...previous.unifiedDecks?.[deckKey],
      [deckField]: field === 'power' ? (value === '' ? '' : Number(value) * 10000) : value,
      ...(field === 'internalValue' ? { isManualInternalEdit: true } : {}),
    } },
  };
}
