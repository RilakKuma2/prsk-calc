import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from '../contexts/LanguageContext';
import useModalAccessibility from '../hooks/useModalAccessibility';
import { groupMysekaiWeatherDays, loadMysekaiWeather, mysekaiWeatherDate, mysekaiWeatherInfo, mysekaiWeatherPeriodStart, mysekaiWeatherTomorrow } from '../utils/mysekaiWeather';
import './MysekaiWeather.css';

function WeatherIcon({ id, label = false }) {
    const { t } = useTranslation();
    const info = mysekaiWeatherInfo(id);
    const name = id && info.icon ? t(`weather.names.${id}`) : t('weather.unknown');
    const [failed, setFailed] = useState(null);
    return <span className="calc-weather-value" title={name}>
        {info.icon && failed !== info.icon ? <img src={info.icon} alt={label ? '' : name} width="40" height="40" loading="lazy" decoding="async" onError={() => setFailed(info.icon)} />
            : <span className="calc-weather-unknown" aria-label={name}>—</span>}
        {label && <span className="calc-weather-name">{name}</span>}
    </span>;
}

function WeatherHistory({ onClose }) {
    const { t, language } = useTranslation();
    const [data, setData] = useState(null);
    const [error, setError] = useState(false);
    const [loading, setLoading] = useState(true);
    const [attempt, setAttempt] = useState(0);
    const closeRef = useRef(null);
    const dialogRef = useModalAccessibility({ isOpen: true, onClose, initialFocusRef: closeRef });
    useEffect(() => {
        let alive = true;
        setLoading(true); setError(false);
        loadMysekaiWeather({ history: true, force: attempt > 0 }).then(result => { if (alive) setData(result); })
            .catch(() => { if (alive) setError(true); }).finally(() => { if (alive) setLoading(false); });
        return () => { alive = false; };
    }, [attempt]);
    const days = useMemo(() => groupMysekaiWeatherDays(data?.records), [data]);
    const today = mysekaiWeatherDate(Date.now()), tomorrow = mysekaiWeatherTomorrow(today);
    const locale = language === 'ja' ? 'ja-JP' : language === 'en' ? 'en-US' : 'ko-KR';
    const dateLabel = date => new Date(`${date}T12:00:00+09:00`).toLocaleDateString(locale, { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' });
    return createPortal(<div className="calc-weather-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
        <section className="calc-weather-modal" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="calc-weather-title" tabIndex={-1}>
            <header className="calc-weather-modal-header">
                <div><h2 id="calc-weather-title">{t('weather.history')}</h2><p>{t('weather.periods')}</p></div>
                <button ref={closeRef} type="button" className="calc-weather-close" onClick={onClose} aria-label={t('weather.close')}>×</button>
            </header>
            <div className="calc-weather-body">
                {loading && !data ? <p className="calc-weather-status" role="status">{t('weather.loading')}</p>
                    : error && !data ? <div className="calc-weather-status" role="alert"><p>{t('weather.error')}</p><button type="button" onClick={() => setAttempt(value => value + 1)}>{t('weather.retry')}</button></div>
                        : !days.length ? <p className="calc-weather-status">{t('weather.empty')}</p> : <table className="calc-weather-table">
                            <thead><tr><th scope="col">{t('weather.date')}</th><th scope="col">{t('weather.morning')}</th><th scope="col">{t('weather.afternoon')}</th></tr></thead>
                            <tbody>{days.map(day => <tr key={day.date} className={day.date === today ? 'is-today' : ''}>
                                <th scope="row"><time dateTime={day.date}>{dateLabel(day.date)}</time>{day.date === today && <span className="calc-weather-today">({t('weather.today')})</span>}{day.date === tomorrow && <span className="calc-weather-tomorrow">({t('weather.tomorrow')})</span>}</th>
                                <td><WeatherIcon id={day.morning?.phenomenaId} label /></td><td><WeatherIcon id={day.afternoon?.phenomenaId} label /></td>
                            </tr>)}</tbody>
                        </table>}
            </div>
        </section>
    </div>, document.body);
}

export default function MysekaiWeather({ compact = false, layout = 'auto' }) {
    const { t } = useTranslation();
    const [data, setData] = useState(null);
    const [now, setNow] = useState(Date.now);
    const [open, setOpen] = useState(false);
    const close = useCallback(() => setOpen(false), []);
    useEffect(() => {
        let alive = true;
        const refresh = () => {
            if (document.visibilityState === 'hidden') return;
            setNow(Date.now());
            loadMysekaiWeather().then(result => { if (alive) setData(result); }).catch(() => {});
        };
        refresh();
        const timer = window.setInterval(refresh, 60000);
        window.addEventListener('focus', refresh);
        document.addEventListener('visibilitychange', refresh);
        return () => { alive = false; window.clearInterval(timer); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); };
    }, []);
    const today = groupMysekaiWeatherDays(data?.records).find(day => day.date === mysekaiWeatherDate(now));
    const morning = today?.morning?.phenomenaId, afternoon = today?.afternoon?.phenomenaId;
    const morningPassed = today?.date ? now >= mysekaiWeatherPeriodStart(today.date, 2) : false;
    const name = id => id && mysekaiWeatherInfo(id).icon ? t(`weather.names.${id}`) : t('weather.unknown');
    const label = t('weather.button', { morning: name(morning), afternoon: name(afternoon) });
    const layoutClass = layout === 'horizontal' ? ' is-horizontal' : layout === 'vertical' ? ' is-vertical' : '';
    return <>
        <button type="button" className={`calc-weather-button${compact ? ' is-compact' : ''}${layoutClass}`} aria-label={label} title={label} aria-haspopup="dialog" onClick={() => setOpen(true)}>
            <span aria-hidden="true" className="calc-weather-pair">
                <span className={`calc-weather-slot${morningPassed ? ' is-passed' : ''}`}><WeatherIcon id={morning} label={!compact} /></span>
                <span className="calc-weather-slot"><WeatherIcon id={afternoon} label={!compact} /></span>
            </span>
        </button>
        {open && <WeatherHistory onClose={close} />}
    </>;
}
