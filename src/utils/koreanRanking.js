import { inflateSync, strFromU8 } from 'fflate';
import { getServerConfig } from '../config/servers';

export function decodeKoreanResponse(bytes) {
    const raw = inflateSync(new Uint8Array(bytes));
    const key = [70, 73, 88, 77, 69]; // Same public response format as the KR ranking board.
    for (let i = 0; i < raw.length; i += 1) raw[i] ^= key[i % key.length];
    const envelope = JSON.parse(strFromU8(raw));
    if (!envelope.success || !envelope.result) throw new Error('Korean ranking API unavailable');
    return envelope.result;
}

async function fetchKoreanApi(path, signal, params = {}) {
    const query = new URLSearchParams({ ...params, t: Math.floor(Date.now() / 60000) * 60 });
    const response = await fetch(`https://krapi.rilaksekai.com/v3/${path}?${query}`, { signal });
    if (!response.ok) throw new Error(`Korean ranking API HTTP ${response.status}`);
    return decodeKoreanResponse(await response.arrayBuffer());
}

const asResponse = value => ({ ok: true, json: async () => value });
const rankRows = rows => (rows || []).filter(row => row.scoreboard_rank > 0 && row.scoreboard_rank <= 100000).map(row => ({
    rank: Number(row.scoreboard_rank), score: Number(row.scoreboard_score),
    ...(row.scoreboard_score_last_hour_banner != null ? { scoreDelta1h: Math.max(0, row.scoreboard_score - row.scoreboard_score_last_hour_banner) } : {}),
}));

export function adaptKoreanRanking(event, board, prediction = {}) {
    const eventInfo = {
        id: event.id, event_type: event.eventType, name: event.name,
        start: event.startAt / 1000, end: event.aggregateAt / 1000,
        len: (event.aggregateAt - event.startAt) / 3600000, asname: event.assetbundleName,
    };
    const fetchedAt = new Date(Number(board.extra.updated) * 1000 + 9 * 3600000).toISOString().slice(0, 19).replace('T', ' ');
    const rows = rankRows(board.data.all);
    const chapters = Object.entries(board.data.wl || {}).map(([character, entries]) => ({
        gameCharacterId: Number(character), eventId: event.id, rankings: rankRows(entries),
    }));
    // A previous event's prediction must never enter the current event's table.
    const currentPrediction = Number(prediction.event_info?.id) === Number(event.id) ? prediction : { data: [], ranks: [], chapters: [] };
    const mainData = { ...currentPrediction, event_info: eventInfo, latest_event: event };
    const assetData = {
        eventId: event.id, event_info: eventInfo, latest_event: event, fetchedAt,
        top100: { rankings: rows.filter(row => row.rank <= 100), userWorldBloomChapterRankings: chapters.map(ch => ({ ...ch, rankings: ch.rankings.filter(row => row.rank <= 100) })) },
        border: { borderRankings: rows.filter(row => row.rank > 100), userWorldBloomChapterRankingBorders: chapters.map(ch => ({ ...ch, rankings: undefined, borderRankings: ch.rankings.filter(row => row.rank > 100) })) },
    };
    return [asResponse(mainData), asResponse(assetData)];
}

export async function fetchKoreanRankingResponses(signal) {
    const prediction = fetch(getServerConfig('kr').predictionUrl, { cache: 'no-store', signal })
        .then(response => response.ok ? response.json() : {}).catch(error => { if (signal?.aborted) throw error; return {}; });
    const [event, board, forecast] = await Promise.all([
        fetchKoreanApi('event/info', signal), fetchKoreanApi('event/scoreboard', signal), prediction,
    ]);
    return adaptKoreanRanking(event, board, forecast);
}


export async function fetchKoreanGraphData(ranks, selectedChapter, signal) {
    const isChapter = selectedChapter && selectedChapter !== 'all';
    const [event, bloom, graphs] = await Promise.all([
        fetchKoreanApi('event/info', signal),
        isChapter ? fetchKoreanApi('event/bloom', signal) : {},
        Promise.all(ranks.map(rank => fetchKoreanApi('event/graph', signal, { rank }))),
    ]);
    let chapter = null;
    let character = null;
    if (isChapter) {
        const ordered = Object.entries(bloom[String(event.id)] || {}).sort((a, b) => a[1].chapter_start - b[1].chapter_start);
        const selection = String(selectedChapter);
        const index = Number(selection.split('-').pop());
        const selected = selection.startsWith('wl-') ? ordered.find(([id]) => Number(id) === index) : ordered[index - 1];
        if (!selected) throw new Error('Korean chapter metadata unavailable');
        [character, chapter] = selected;
    }
    const values = graphs.map((value, index) => {
        const graph = isChapter ? value.data?.graph?.wl?.[character] : value.data?.graph?.all;
        return { rank: ranks[index], points: (graph?.x || []).map((ts, point) => ({ ts: ts / 1000, ep: graph.y[point], type: 'r' })) };
    });
    return {
        event_info: { id: event.id, start: event.startAt / 1000, end: event.aggregateAt / 1000 }, ranks: values,
        chapters: isChapter ? [{ chapter_id: String(selectedChapter), start: chapter.chapter_start, end: chapter.chapter_end, ranks: values }] : [],
    };
}
