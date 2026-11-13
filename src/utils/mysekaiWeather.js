// IDs and icon names: app master mysekaiPhenomenas. Collector-provided display
// names are deliberately ignored (older exports mislabeled ID 9 as thunder).
export const MYSEKAI_WEATHER = {
    1: ['맑음', 'env_sunny'], 2: ['노을', 'env_evening'], 3: ['밤', 'env_night'],
    4: ['여름날', 'env_fine'], 5: ['보름달', 'env_fullmoon'], 6: ['비', 'env_rain'],
    7: ['밤비', 'env_rainnight'], 8: ['천둥', 'env_thunder'], 9: ['유성우', 'env_meteorshower'],
    10: ['눈', 'env_snow'], 11: ['눈밤', 'env_snownight'], 12: ['비눗방울', 'env_soapbubble'],
    13: ['우주', 'env_universe'], 14: ['세카이', 'env_sekai'], 15: ['구름', 'env_cloud'],
    16: ['수중', 'env_underwater'], 17: ['무지개', 'env_rainbow'],
};

export function mysekaiWeatherInfo(id) {
    const entry = MYSEKAI_WEATHER[id];
    return entry ? { name: entry[0], icon: `https://asset.rilaksekai.com/mysekai/site/sitemap/texture/icon_${entry[1]}.webp` }
        : { name: id ? `날씨 #${id}` : '기록 없음', icon: null };
}

export function mysekaiWeatherDate(value) {
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
        const date = new Date(`${value}T00:00:00Z`);
        return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : null;
    }
    const numeric = typeof value === 'number' || (typeof value === 'string' && /^\d{13}$/.test(value));
    const time = numeric ? Number(value) : typeof value === 'string' ? Date.parse(value) : NaN;
    if (!Number.isFinite(time) || time < 946684800000 || time > 4102444800000) return null;
    // 마이세카이는 오전 5시(05:00 KST)에 날짜가 리셋되므로 5시간 전(time + 4h) 기준 날짜를 계산
    return new Date(time + 4 * 3600000).toISOString().slice(0, 10);
}

export function mysekaiWeatherTomorrow(dateStr) {
    if (!dateStr) return null;
    const d = new Date(`${dateStr}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString().slice(0, 10);
}

export function mysekaiWeatherPeriodStart(date, periodId) {
    return Date.parse(`${date}T${periodId === 1 ? '05' : '17'}:00:00+09:00`);
}

export function mergeMysekaiWeatherRecords(historyRecords = [], latestRecords = []) {
    const map = new Map();
    for (const r of historyRecords || []) {
        if (r?.date && r?.periodId) map.set(`${r.date}:${r.periodId}`, r);
    }
    for (const r of latestRecords || []) {
        if (r?.date && r?.periodId) map.set(`${r.date}:${r.periodId}`, r);
    }
    return [...map.values()].sort((a, b) => b.date.localeCompare(a.date) || a.periodId - b.periodId);
}

export function groupMysekaiWeatherDays(records) {
    const days = new Map();
    for (const record of records || []) {
        if (!days.has(record.date)) days.set(record.date, { date: record.date, morning: null, afternoon: null });
        days.get(record.date)[record.periodId === 1 ? 'morning' : 'afternoon'] = record;
    }
    return [...days.values()].sort((a, b) => b.date.localeCompare(a.date));
}

const entries = new Map();
export function loadMysekaiWeather({ history = false, force = false } = {}) {
    const key = history ? 'history' : 'latest';
    const age = history ? 60000 : 5 * 60000;
    const old = entries.get(key);
    if (old?.promise) return old.promise;
    if (!force && old?.data && Date.now() - old.at < age) return Promise.resolve(old.data);
    const entry = { data: old?.data, at: old?.at || 0 };
    entry.promise = Promise.all([import('./dataLoader'), import('../config/env')]).then(async ([loader, env]) => {
        const base = env.AUTH_BASE_URL || 'https://api.rilakbest.com';
        if (history) {
            const [histData, latestData] = await Promise.all([
                loader.fetchJsonWithTimeout(env.joinUrl(base, 'api/mysekai/weather/history'), 10000).catch(() => null),
                loader.fetchJsonWithTimeout(env.joinUrl(base, 'api/mysekai/weather'), 10000).catch(() => null)
            ]);
            const mergedRecords = mergeMysekaiWeatherRecords(histData?.records, latestData?.records);
            if (!mergedRecords.length && (!histData || !latestData)) throw new Error('Invalid weather data');
            const data = { schemaVersion: 1, updatedAt: latestData?.updatedAt || histData?.updatedAt, records: mergedRecords };
            entry.data = data; entry.at = Date.now();
            return data;
        }
        const data = await loader.fetchJsonWithTimeout(env.joinUrl(base, 'api/mysekai/weather'), 10000);
        if (data?.schemaVersion !== 1 || !Array.isArray(data.records)) throw new Error('Invalid weather data');
        entry.data = data; entry.at = Date.now();
        return data;
    }).finally(() => { entry.promise = null; });
    entries.set(key, entry);
    return entry.promise;
}
