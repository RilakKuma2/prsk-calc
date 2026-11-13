// Calendar-year shifting preserves local event dates and clamps Feb 29 to Feb 28.
export function shiftEventYear(timestamp, years = 1) {
    const value = new Date(Number(timestamp));
    if (!Number.isFinite(value.getTime())) return null;
    const month = value.getMonth();
    const targetYear = value.getFullYear() + years;
    const lastDay = new Date(targetYear, month + 1, 0).getDate();
    value.setFullYear(targetYear, month, Math.min(value.getDate(), lastDay));
    return value;
}

const dateKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export function buildShiftedEventCalendar(events, gameCharacterUnits = []) {
    if (!Array.isArray(events)) return [];
    const characterByUnit = new Map((Array.isArray(gameCharacterUnits) ? gameCharacterUnits : []).map(unit => [Number(unit.id), Number(unit.gameCharacterId)]));
    return events.filter(event => event && ['marathon', 'cheerful_carnival', 'world_bloom'].includes(event.eventType) && event.startAt && event.aggregateAt && event.name).map(event => {
        const start = shiftEventYear(event.startAt);
        const end = shiftEventYear(event.aggregateAt);
        if (!start || !end) return null;
        return {
            _key: `jp-shifted-event:${event.id}`, category: 'game_event', categoryKo: '이벤트', categoryJa: 'イベント',
            titleKo: event.name_kr || event.name, titleJa: event.name,
            startDate: dateKey(start), endDate: dateKey(end), unitCodes: event.unit ? [event.unit] : [],
            characterIds: event.storyCharacterIds || [],
            bannerCharacterId: characterByUnit.get(Number(event.bannerGameCharacterUnitId)) || null,
            bannerUrl: `https://asset.rilaksekai.com/event_story/${event.assetbundleName || `event_${event.id}`}/screen_image/banner_event_story.webp`,
        };
    }).filter(Boolean);
}
