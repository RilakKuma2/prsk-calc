import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from '../../contexts/LanguageContext';
import { getMissingSimulatorAreaInputs, readPresetNumber, readSimulatorAreaSettings } from '../common/EventBonusCalculatorModal';
import { hasImportedCardInfo, normalizeRecommendationSupportBonus, recommendationControls, recommendedMainDeckValues } from '../../utils/deckRecommendation';
import { CARD_COLLECTION_KEY } from '../../utils/recognitionImport';
import { DEFAULT_AUTO_EVENT_OVERRIDE, watchAutoEventOverride } from '../../utils/eventInfoUtils';
import { markSimulatorRanksEntered, SIMULATOR_AREA_OPENED, storeSimulatorAreaEdits } from '../../utils/simulatorArea';
import { readJsonStorage, readStorageItem, writeJsonStorage, writeStorageItem } from '../../utils/safeStorage';

const EventDeckRecommendationModal = lazy(() => import('../common/EventDeckRecommendationModal'));

export default function StandaloneRecommendation({ onClose, onApply }) {
    const { t } = useTranslation();
    const [preset] = useState(() => readPresetNumber('ebc_active_area_preset'));
    const [area, setArea] = useState(() => readSimulatorAreaSettings(preset));
    const [request, setRequest] = useState(null), [failed, setFailed] = useState(false);
    const missingNotified = useRef(false);
    useEffect(() => {
        const collection = readJsonStorage(CARD_COLLECTION_KEY, {});
        const importRequired = !hasImportedCardInfo(collection);
        if (importRequired && !missingNotified.current) {
            missingNotified.current = true;
            window.dispatchEvent(new CustomEvent('show-toast', { detail: { type: 'error', duration: 2400, message: t('support.recommend_import_required') } }));
        }
        window.dispatchEvent(new CustomEvent(SIMULATOR_AREA_OPENED));
        const manual = readJsonStorage('ebc_is_manual_event', false) === true;
        const applyEvent = override => {
            const eventOverride = override || DEFAULT_AUTO_EVENT_OVERRIDE;
            const isWorldLink = manual ? readJsonStorage('ebc_is_world_link', false) : eventOverride.attr === 'wl';
            setRequest({ cards: [], collection, areaSettings: area, eventOverride, isWorldLink,
                eventControls: manual ? recommendationControls(eventOverride, isWorldLink) : {},
                supportBonus: normalizeRecommendationSupportBonus(readStorageItem('ebc_support_bonus')) });
        };
        if (manual) {
            applyEvent(readJsonStorage('ebc_event_override', DEFAULT_AUTO_EVENT_OVERRIDE));
            return undefined;
        }
        if (importRequired) applyEvent(DEFAULT_AUTO_EVENT_OVERRIDE);
        return watchAutoEventOverride(applyEvent, () => setFailed(true));
        // Snapshot the selected simulator preset once; edits stay inside the open recommendation.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const missingInputs = useMemo(() => getMissingSimulatorAreaInputs(area, preset, t), [area, preset, t]);
    const preparing = <div className="ebc-recommend-overlay"><section className="ebc-recommend-modal" role="dialog" aria-modal="true" aria-label={t('support.recommend_deck')}>
        <header><h3>{t('support.recommend_deck')}</h3><button type="button" onClick={onClose} aria-label={t('support.close')}>×</button></header>
        <div className="ebc-recommend-body"><p role={failed ? 'alert' : 'status'}>{t(failed ? 'support.recommend_failed' : 'support.recommend_loading')}</p></div>
    </section></div>;
    if (!request) return preparing;
    return <Suspense fallback={preparing}><EventDeckRecommendationModal request={request} onClose={onClose} missingInputs={missingInputs}
        onAreaChange={(next, rankChanged) => {
            writeJsonStorage(`ebc_area_preset_${preset}`, next); storeSimulatorAreaEdits(next);
            if (rankChanged) markSimulatorRanksEntered(preset);
            setArea(next);
        }} onSupportBonusChange={value => writeStorageItem('ebc_support_bonus', value)}
        onApply={(deck, cards) => onApply(recommendedMainDeckValues(deck, cards))} /></Suspense>;
}
