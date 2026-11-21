import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from '../contexts/LanguageContext';
import { readJsonStorage, writeJsonStorage } from '../utils/safeStorage';
import MysekaiWeather from './MysekaiWeather';
import { useServer } from '../contexts/ServerContext';
import { getServerConfig } from '../config/servers';
import './EventHeaderBanner.css';
import { getBannerRevealTime } from '../utils/eventTiming';
import { translateUiText } from '../utils/uiText';

export { getBannerRevealTime };

const EVENT_STORAGE_KEY = 'prsk_current_event_cache';

const DAY_OF_WEEK = {
    ko: ['일', '월', '화', '수', '목', '금', '토'],
    ja: ['日', '月', '火', '水', '木', '金', '土'],
    en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
};

export const getBannerUrl = (assetbundleName, id, server = 'jp') => {
    const name = assetbundleName || `event_${id}`;
    return `${getServerConfig(server).assetBase}/event_story/${name}/screen_image/banner_event_story.webp`;
};

export const selectCurrentOrLatestEvent = (events, now = Date.now()) => {
    if (!Array.isArray(events)) return null;
    const normalEvents = events.filter(e => e && e.eventType !== 'chapter' && e.name);
    if (!normalEvents.length) return null;

    // Filter events that are allowed to be revealed at current time `now`
    // (i.e. now is >= 15:00 KST on the day before startAt)
    const revealableEvents = normalEvents.filter(e => {
        if (!e.startAt) return true;
        const revealTime = getBannerRevealTime(Number(e.startAt));
        return now >= revealTime;
    });

    const candidatePool = revealableEvents.length > 0 ? revealableEvents : normalEvents;

    // 1. Check if there's an ongoing event right now (or ended within 3 hours)
    const THREE_HOURS_MS = 3 * 3600 * 1000;
    const ongoingEvents = candidatePool.filter(e => {
        const start = Number(e.startAt) || 0;
        const end = Number(e.aggregateAt || e.closedAt) || 0;
        return start <= now && now <= (end + THREE_HOURS_MS);
    });

    if (ongoingEvents.length > 0) {
        return ongoingEvents
            .slice()
            .sort((a, b) => (Number(b.startAt) || 0) - (Number(a.startAt) || 0) || (b.id || 0) - (a.id || 0))[0];
    }

    // 2. If no event is ongoing: pick the most recent revealable event
    // (If the upcoming event passed revealTime, it is picked. If not, the previous ended event is picked).
    return candidatePool
        .slice()
        .sort((a, b) => (Number(b.startAt) || 0) - (Number(a.startAt) || 0) || (b.id || 0) - (a.id || 0))[0] || null;
};

export const getEventDdayText = (startAt, endAt, language = 'ko', now = new Date()) => {
    if (!endAt) return null;
    const nowTime = now.getTime();
    if (nowTime >= endAt) {
        return language === 'ja' ? '終了' : language === 'en' ? 'Ended' : '종료';
    }
    if (startAt && nowTime < startAt) {
        const startD = new Date(startAt);
        const nowMid = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const startMid = new Date(startD.getFullYear(), startD.getMonth(), startD.getDate()).getTime();
        const diff = Math.round((startMid - nowMid) / 86400000);
        if (diff <= 0) return language === 'ja' ? '今日開始' : language === 'en' ? 'Starts today' : '오늘 시작';
        return language === 'ja' ? `開始 D-${diff}` : language === 'en' ? `Starts in D-${diff}` : `시작 D-${diff}`;
    }
    const endD = new Date(endAt);
    const nowMid = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const endMid = new Date(endD.getFullYear(), endD.getMonth(), endD.getDate()).getTime();
    const diff = Math.round((endMid - nowMid) / 86400000);
    if (diff <= 0) return 'D-Day';
    return `D-${diff}`;
};

export const calculateEventTimeMetrics = (startAt, endAt, now = Date.now()) => {
    if (!startAt || !endAt || endAt <= startAt) return null;
    const totalDuration = endAt - startAt;
    const totalHours = totalDuration / 3600000;
    const isUpcoming = now < startAt;
    const isEnded = now >= endAt;

    let elapsed = 0;
    let progress = 0;
    if (isEnded) {
        elapsed = totalDuration;
        progress = 100;
    } else if (!isUpcoming) {
        elapsed = Math.max(0, now - startAt);
        progress = Math.min(100, Math.max(0, (elapsed / totalDuration) * 100));
    }
    const elapsedHours = elapsed / 3600000;

    return {
        totalHours,
        elapsedHours,
        progress,
        isUpcoming,
        isEnded,
    };
};

const formatEventDate = (ts, language) => {
    if (!ts) return null;
    const d = new Date(ts);
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const dayIdx = d.getDay();
    const dayLabel = (DAY_OF_WEEK[language] || DAY_OF_WEEK.ko)[dayIdx];
    let dayColor = 'var(--theme-text-muted)';
    if (dayIdx === 0) dayColor = '#f87171';
    else if (dayIdx === 6) dayColor = '#60a5fa';

    return (
        <span className="calc-event-date-item">
            <span>{month}.{day}</span>
            <span className="calc-event-date-day" style={{ color: dayColor }}>({dayLabel})</span>
        </span>
    );
};

export default function EventHeaderBanner({ onBannerClick, weatherControl = null }) {
    const { language } = useTranslation();
    const { server, isKorean, eventsUrl } = useServer();
    const cacheKey = server === 'jp' ? EVENT_STORAGE_KEY : `${EVENT_STORAGE_KEY}_kr`;
    const regionMark = isKorean ? <span className="calc-event-region-mark" aria-label={language === 'ja' ? '韓国サーバー' : language === 'en' ? 'Korean server' : '한국 서버'}>KR</span> : null;
    const [event, setEvent] = useState(() => readJsonStorage(cacheKey, null));
    const [now, setNow] = useState(Date.now());

    // Update real-time clock every 30 seconds for progress gauge
    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 30000);
        return () => clearInterval(timer);
    }, []);

    // Fetch latest events
    useEffect(() => {
        let isCancelled = false;
        const controller = new AbortController();

        fetch(eventsUrl, { cache: 'no-store', signal: controller.signal })
            .then(res => {
                if (!res.ok) throw new Error(`Event API HTTP ${res.status}`);
                return res.json();
            })
            .then(data => {
                if (isCancelled || !Array.isArray(data)) return;
                const selected = selectCurrentOrLatestEvent(data, Date.now());
                if (selected) {
                    setEvent(selected);
                    writeJsonStorage(cacheKey, selected);
                }
            })
            .catch(() => {
                // Silently keep cached event on network failure
            });

        return () => {
            isCancelled = true;
            controller.abort();
        };
    }, [eventsUrl, cacheKey]);

    const startAt = event?.startAt ? Number(event.startAt) : null;
    const endAt = (event?.aggregateAt || event?.closedAt) ? Number(event.aggregateAt || event.closedAt) : null;

    const dDayText = useMemo(() => {
        return getEventDdayText(startAt, endAt, language, new Date(now));
    }, [startAt, endAt, language, now]);

    if (!event) {
        return (
            <div className="calc-event-header">
                <div className={`calc-event-row ${isKorean ? 'is-kr' : ''}`}>
                    {regionMark}
                    <div className="calc-event-main-col">
                        <div className="calc-event-banner-skeleton" />
                        <div className="calc-event-date-skeleton" />
                    </div>
                    <div className="calc-event-weather-slot">
                        {!isKorean && (weatherControl || <MysekaiWeather layout="vertical" />)}
                    </div>
                </div>
            </div>
        );
    }

    const bannerUrl = getBannerUrl(event.assetbundleName, event.id, server);
    const isSpecialBadge = dDayText === 'D-Day' || dDayText === '종료' || dDayText === '終了' || dDayText === 'Ended';

    return (
        <div className="calc-event-header">
            <div className={`calc-event-row ${isKorean ? 'is-kr' : ''}`}>
                    {regionMark}
                {/* Left Column: Reduced Banner Image + Date & D-Day */}
                <div className="calc-event-main-col">
                    <div className="calc-event-banner-shell">
                        <img
                            src={bannerUrl}
                            alt={event.name_kr || event.name || 'Event Banner'}
                            className="calc-event-banner-img"
                            onClick={onBannerClick}
                            role={onBannerClick ? 'button' : undefined}
                            tabIndex={onBannerClick ? 0 : undefined}
                            onKeyDown={onBannerClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') onBannerClick(); } : undefined}
                            title={onBannerClick ? translateUiText(language, '이벤트 일정 달력 보기') : undefined}
                        />
                    </div>

                    {/* Date Range & D-Day */}
                    {startAt && endAt && (
                        <div className="calc-event-date-row">
                            <span className="calc-event-dates">
                                {formatEventDate(startAt, language)} ~ {formatEventDate(endAt, language)}
                            </span>
                            {dDayText && (
                                <span className={`calc-event-dday-badge ${isSpecialBadge ? 'is-ended' : ''}`}>
                                    {dDayText}
                                </span>
                            )}
                        </div>
                    )}
                </div>

                {/* Right Column: Mysekai Weather extending across banner + D-5 row */}
                <div className="calc-event-weather-slot">
                    {!isKorean && (weatherControl || <MysekaiWeather layout="vertical" />)}
                </div>
            </div>
        </div>
    );
}
