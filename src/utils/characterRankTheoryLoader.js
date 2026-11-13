// Heavy theory data is loaded only on the character-rank tab, independently of inputs.
import { fetchJsonWithTimeout, getMusicMetas } from './dataLoader';
import { rankAssetUrl, rankApiUrl, loadRankMaster, RANK_REFRESH_MS } from './characterRankData';
import { loadMysekaiTalkData } from '../components/mysekaiTalks/mysekaiTalkData';
import { characterMapping, getCharacterNameById } from './characterMapping';
import { calculateCharacterRankTheory } from './characterRankTheory';
import { calculateChallengeHistory } from './challengeHistory';
import { buildNuiReleases } from './nuiAvailability';
import { cardReleaseAt, commonAreaAvailability, gameDay, gameDayStart } from './progression';
import rewards from '../data/progressionRewards.json';
import baseline from '../data/challengeBaseline20260930.json';
import { getSelectedServer, normalizeServer } from '../config/servers';

const caches = new Map();
export function loadCharacterRankTheory(now = Date.now(), server = getSelectedServer()) {
    const region = normalizeServer(server);
    const cached = caches.get(region);
    if (cached && now >= cached.at && now - cached.at < RANK_REFRESH_MS && gameDay(now) === gameDay(cached.at)) return cached.promise;
    const entry = { at: now };
    entry.promise = calculate(now, region).catch(error => { if (caches.get(region) === entry) caches.delete(region); throw error; });
    caches.set(region, entry);
    return entry.promise;
}
async function calculate(now, server) {
    const names = ['stamps', 'actionSets', 'characterArchiveVoices', 'musicVocals', 'cardEpisodes',
        'mysekaiFixtureTags', 'character2ds', 'ingameCutinCharacters', 'releaseConditions',
        'musics', 'unitStories', 'eventStories', 'events', 'storyMissions', 'worldBlooms',
        'cards', 'musicDifficulties', 'mysekaiMissionPasses', 'liveMissionPeriods', 'mysekaiLiveMissionRewardGameCharacters'];
    const [master, entries, apiCards, songs, catalog, metas, talks] = await Promise.all([
        loadRankMaster(server),
        Promise.all(names.map(async name => [name, await fetchJsonWithTimeout(rankAssetUrl(`suite/${name}.json`, server))])),
        fetchJsonWithTimeout(rankApiUrl('cards')).catch(error => { if (server === 'kr') return []; throw error; }),
        fetchJsonWithTimeout(rankApiUrl('songs')),
        fetchJsonWithTimeout(rankAssetUrl('data/area_items.json')),
        getMusicMetas(),
        loadMysekaiTalkData({ language: 'ja', server }),
    ]);
    const data = Object.fromEntries(entries);
    const descriptionsById = new Map(apiCards.map(card => [Number(card.id), card]));
    const cards = (server === 'kr' ? data.cards.map(raw => {
        const description = descriptionsById.get(Number(raw.id)), birthday = raw.cardRarityType === 'rarity_birthday';
        const releasedAt = cardReleaseAt(raw);
        return { ...description, ...raw, id: Number(raw.id), characterId: Number(raw.characterId),
            character: description?.character || getCharacterNameById(Number(raw.characterId)),
            rarity: birthday ? 'birthday' : Number(raw.cardRarityType?.replace('rarity_', '')),
            type: birthday ? 'Birthday' : description?.type || 'Normal', attribute: raw.attr,
            // Unknown release dates stay in the upper estimate; explicit future dates do not.
            releaseAt: Number.isFinite(releasedAt) ? releasedAt : 0 };
    }) : apiCards.map(card => ({ ...card,
        characterId: Number(characterMapping[card.character]?.id || card.characterId || 0), releaseAt: cardReleaseAt(card) })))
        .filter(card => card.releaseAt <= now);
    const areaData = { ...data, songs, catalog, rewards };
    const common = commonAreaAvailability(areaData, now);
    const nuiReleases = buildNuiReleases({ passes: data.mysekaiMissionPasses, periods: data.liveMissionPeriods,
        characters: data.mysekaiLiveMissionRewardGameCharacters });
    // KR still has the original 150-stage cap. Its theory uses all completed
    // stage rewards rather than JP's post-150 history and saved baseline.
    const legacyChallenge = server === 'kr' && master.stages.length > 0 && !master.stages.some(stage => stage.rank >= 151);
    const history = legacyChallenge ? Object.fromEntries(Array.from({ length: 26 }, (_, index) => {
        const id = index + 1;
        const stages = master.stages.filter(stage => stage.characterId === id);
        const maxRank = Math.max(0, ...stages.map(stage => stage.rank));
        return [id, { rank: maxRank + 1, maxRank, isEx: true,
            exp: stages.reduce((total, stage) => total + (stage.completeStageCharacterExp || 0), 0) }];
    })) : await calculateChallengeHistory({ cards, rawCards: data.cards, stages: master.stages, metas,
        difficulties: data.musicDifficulties, nuiReleases, areaData, now, baseline: server === 'jp' ? baseline : null,
        yieldTask: () => new Promise(resolve => setTimeout(resolve, 0)) });
    const mySekaiTalkCounts = {};
    Object.values(talks.scenariosByFixture).flat().forEach(scenario => {
        (scenario.participantCharIds || [scenario.primaryCharacterId]).forEach(id => {
            (mySekaiTalkCounts[id] ||= new Set()).add(`${scenario.assetbundleName}:${scenario.lua}`);
        });
    });
    const calculationInputs = { cards, rawCards: data.cards, stamps: data.stamps, actionSets: data.actionSets,
        voices: data.characterArchiveVoices, musicVocals: data.musicVocals, cardEpisodes: data.cardEpisodes,
        mySekaiTalkCounts, ingameCutinCharacters: data.ingameCutinCharacters, releaseConditions: data.releaseConditions,
        sdToBaseIdMap: Object.fromEntries(data.character2ds.filter(row => row.characterType === 'game_character' && row.characterId).map(row => [row.id, row.characterId])),
        charIdToFixtureTagId: Object.fromEntries(data.mysekaiFixtureTags.filter(row => row.mysekaiFixtureTagType === 'game_character').map(row => [row.externalId, row.id])),
        fixtures: talks.fixtures, characterMissionsJP: master.missions, parameterGroups: master.groups, levelsData: master.levels,
        challengeState: { result: history }, commonArea: common, now, commonAreaLevel: common.level, rankDate: gameDayStart(gameDay(now)),
        texts: { MISSION: {}, UI: { CHALLENGE_EX: 'challenge_stage', ETC: 'etc' } },
    };
    const result = { included: {}, excluded: {} };
    for (let id = 1; id <= 26; id++) {
        await new Promise(resolve => setTimeout(resolve, 0));
        const character = calculateCharacterRankTheory({ ...calculationInputs, characterIds: [id] });
        Object.assign(result.included, character.included);
        Object.assign(result.excluded, character.excluded);
    }
    return { ...result, now, common, master };
}
