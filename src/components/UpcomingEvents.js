import React, { useEffect, useState } from 'react';
import { characterBirthdays } from '../data/characterBirthdays';
import { useTranslation } from '../contexts/LanguageContext';
import AnniversaryShop from './AnniversaryShop';
import EventHeaderBanner from './EventHeaderBanner';
import './EventHeaderBanner.css';
import { translateUiText } from '../utils/uiText';

export const getUpcomingBirthdays = () => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return characterBirthdays
        .map(char => {
            const [bMonth, bDay] = char.date.split('.').map(Number);

            let nextBirthday = new Date(today.getFullYear(), bMonth - 1, bDay);
            if (nextBirthday < today) {
                nextBirthday.setFullYear(today.getFullYear() + 1);
            }

            const acqDate = new Date(nextBirthday);
            acqDate.setDate(nextBirthday.getDate() - 3);

            const diffTime = nextBirthday.getTime() - today.getTime();
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

            return {
                ...char,
                nextBirthday,
                acqDate,
                diffDays
            };
        })
        .filter(item => item.diffDays >= 0 && item.diffDays <= 7)
        .sort((a, b) => a.diffDays - b.diffDays);
};

const UpcomingEvents = ({ children = null, calendarAction = null, onCalendarOpen = null }) => {
    const { language } = useTranslation();
    const [isVisible, setIsVisible] = useState(true);
    const [events, setEvents] = useState(getUpcomingBirthdays);

    // Keep the D-day display correct when the app stays open across midnight.
    useEffect(() => {
        let timeoutId;
        const scheduleRefresh = () => {
            const now = new Date();
            const nextMidnight = new Date(now);
            nextMidnight.setDate(now.getDate() + 1);
            nextMidnight.setHours(0, 0, 1, 0);
            timeoutId = window.setTimeout(() => {
                setEvents(getUpcomingBirthdays());
                scheduleRefresh();
            }, nextMidnight.getTime() - now.getTime());
        };
        scheduleRefresh();
        return () => window.clearTimeout(timeoutId);
    }, []);

    const getWeekday = (date) => {
        const daysKo = ['일', '월', '화', '수', '목', '금', '토'];
        const daysJa = ['日', '月', '火', '水', '木', '金', '土'];
        const daysEn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        const dayIdx = date.getDay();
        return language === 'ja' ? daysJa[dayIdx] : language === 'en' ? daysEn[dayIdx] : daysKo[dayIdx];
    };

    const formatDate = (date) => {
        return `${date.getMonth() + 1}.${date.getDate()}(${getWeekday(date)})`;
    };

    return (
        <div className="schedule-header-shell">
            <AnniversaryShop />

            {/* Event Header Banner (Banner image + Vertical Weather Beside It, Dates + D-Day, Clean Progress bar) */}
            <EventHeaderBanner onBannerClick={onCalendarOpen} />

            {/* Small Amatsuyu Notification Pill Floating Below */}
            {isVisible && events.length > 0 && (
                <div className="calc-amatsuyu-strip">
                    <div className="calc-amatsuyu-list">
                        {events.map((event) => {
                            const acqEndDate = new Date(event.nextBirthday);
                            acqEndDate.setDate(event.nextBirthday.getDate() - 1);
                            const charName = language === 'ja' ? event.nameJa : language === 'en' ? (event.nameEn || event.nameKo) : event.nameKo;
                            const ddayText = event.diffDays === 0 ? 'D-Day' : `D-${event.diffDays}`;
                            const amatsuyuLabel = language === 'ja' ? 'あまつゆ' : language === 'en' ? 'Amatsuyu' : '아마츠유';
                            const birthdayLabel = language === 'ja' ? '誕生日' : language === 'en' ? 'Birthday' : '생일';

                            return (
                                <div key={event.nameKo} className="calc-amatsuyu-item">
                                    <div className="calc-amatsuyu-avatar-wrap" style={{ borderColor: event.color }}>
                                        <img
                                            src={`/assets/characters/${event.image}.webp`}
                                            alt={charName}
                                            className="calc-amatsuyu-avatar"
                                        />
                                    </div>
                                    <div className="calc-amatsuyu-info">
                                        <div className="calc-amatsuyu-main">
                                            <span className="calc-amatsuyu-name">{charName}</span>
                                            <span className="calc-amatsuyu-dday" style={{ backgroundColor: event.color }}>
                                                {ddayText}
                                            </span>
                                        </div>
                                        <div className="calc-amatsuyu-dates">
                                            <span>{amatsuyuLabel} <b>{formatDate(event.acqDate)}~{formatDate(acqEndDate)}</b></span>
                                            <span className="calc-amatsuyu-divider">·</span>
                                            <span>{birthdayLabel} <b>{formatDate(event.nextBirthday)}</b></span>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        className="calc-amatsuyu-close"
                                        onClick={() => setIsVisible(false)}
                                        aria-label={translateUiText(language, '생일·아마츠유 알림 닫기')}
                                        title={translateUiText(language, '닫기')}
                                    >
                                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                            <line x1="18" y1="6" x2="6" y2="18" />
                                            <line x1="6" y1="6" x2="18" y2="18" />
                                        </svg>
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {children}
            {calendarAction}
        </div>
    );
};

export default UpcomingEvents;
