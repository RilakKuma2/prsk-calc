import React, { useEffect, useState } from 'react';
import { useTranslation } from '../../contexts/LanguageContext';
import { normalizeRecommendationSupportBonus, WL_SUPPORT_THEORY } from '../../utils/deckRecommendation';
import './WorldLinkSupportInputs.css';

export default function WorldLinkSupportInputs({ value, onChange }) {
    const { t } = useTranslation();
    const [text, setText] = useState(String(value));
    useEffect(() => setText(String(value)), [value]);
    return <div className="ebc-wl-support-inputs">
        <label><span>{t('support.support_bonus')} <small>{t('support.recommend_support_theory', { value: WL_SUPPORT_THEORY })}</small></span>
            <div><input type="number" inputMode="decimal" min="0" max={WL_SUPPORT_THEORY} step="0.1" value={text}
                aria-label={t('support.support_bonus')} onFocus={event => event.target.select()}
                onChange={event => { const raw = event.target.value; setText(raw); if (raw !== '' && Number.isFinite(Number(raw))) onChange(normalizeRecommendationSupportBonus(raw)); }}
                onBlur={() => setText(String(value))} /><b>%</b></div></label>
        <label><span>{t('support.support_shop_bonus')}</span>
            <div className="ebc-wl-support-readonly"><input type="number" value={value / 2} readOnly aria-label={t('support.support_shop_bonus')} /><b>%</b></div></label>
    </div>;
}
