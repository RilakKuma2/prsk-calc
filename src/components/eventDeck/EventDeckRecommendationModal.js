// The recommendation view is copied from sekai-statics EventDeckModal.
// Only the host data/storage adapter and calculator Apply action differ.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from '../../contexts/LanguageContext';
import { numberLocale, useEventDeckText } from './i18n';
import useModalAccessibility from '../../hooks/useModalAccessibility';
import { loadRecognitionState } from '../../utils/recognitionImport';
import { hasImportedCardInfo, loadDeckRecommendationInput, recommendationControls, recommendationSettings, simulatorAreaFromRecommendation, simulatorEventFromRecommendation } from '../../utils/deckRecommendation';
import { readJsonStorage, writeJsonStorage } from '../../utils/safeStorage';
import { resolveEventDeckControls, resolveEventDeckSettings, cardCharacterId } from './settings';
import { normalizeExcludedCardIds, toggleExcludedCard, clearUnavailableLeaders } from './cardSelection';
import EventDeckControls from './EventDeckControls';
import EventDeckAreaSettings, { EventDeckAreaBatch } from './EventDeckAreaSettings';
import EventDeckExcludedCards from './EventDeckExcludedCards';
import CardThumbnail from './CardThumbnail';
import ToolbarButton from './common/ToolbarButton';
import FloatingModalCloseButton from './common/FloatingModalCloseButton';
import LoadingSpinner from './common/LoadingSpinner';
import './EventDeckModal.css';
import './compat.css';

const NUMBER_FIELDS = [['externalSkill', '다른 멤버 내부치 %', 0, 1000, 1], ['externalPower', '다른 멤버 종합력', 1, 1000000, 1000]];
const RECOMMENDATION_LABELS = { points: '최고 효율', featured: '인선 위주', internal: '내부치 우선', leaderSkill: '리더 스킬 · 이벤포 우선', unit: '유닛 통일', mastery: '고마랭 비인선', power: '종합력 우선' };
const AREA_FIELDS = ['areaOverrides', 'gateLevels', 'characterRanks', 'nuiOverrides', 'titlePower', 'commonBonus', 'multiUnitBonus', 'useStoredAreas'];
const EMPTY_CARDS = [];

export default function EventDeckRecommendationModal({ request, onClose, onApply, onAreaChange, onSupportBonusChange, missingInputs: suppliedMissing }) {
    const { t } = useTranslation();
    const { tr, language } = useEventDeckText();
    const format = value => Math.round(value).toLocaleString(numberLocale(language));
    const importRequired = !hasImportedCardInfo(request.collection);
    const [view, setView] = useState('results');
    const [overrides, setOverridesState] = useState(() => ({ ...recommendationSettings(request.areaSettings),
        ...readJsonStorage('ebc_recommendation_controls', {}), ...(request.eventControls || recommendationControls(request.eventOverride, request.isWorldLink)),
        ...readJsonStorage('ebc_recommendation_leaders', {}),
        ...readJsonStorage('ebc_recommendation_settings', {}), supportBonus: request.supportBonus,
        excludedCardIds: normalizeExcludedCardIds(readJsonStorage('ebc_recommendation_excluded_cards', [])) }));
    const overridesRef = useRef(overrides);
    const [prepared, setPrepared] = useState(null), [result, setResult] = useState(null), [error, setError] = useState('');
    const [stage, setStage] = useState('데이터를 불러오는 중'), [retry, setRetry] = useState(0);
    const completed = useRef(null), closeRef = useRef(null);
    const dialogRef = useModalAccessibility({ isOpen: true, onClose, initialFocusRef: closeRef });
    const settings = useMemo(() => resolveEventDeckSettings(overrides), [overrides]);
    const controls = useMemo(() => resolveEventDeckControls(overrides), [overrides]);
    const excludedCardIds = useMemo(() => normalizeExcludedCardIds(overrides.excludedCardIds), [overrides.excludedCardIds]);
    const cards = prepared?.input.cards || request.cards || EMPTY_CARDS;
    const collection = useMemo(() => ({ value: prepared?.input.collection || request.collection, status: 'ready' }), [prepared, request.collection]);
    const master = prepared ? { masters: prepared.input.masters } : null;
    const event = prepared?.input.event || { id: 0, eventType: request.isWorldLink ? 'world_bloom' : 'marathon' };
    const account = { area: { effects: prepared?.effects || {} } };
    const nui = useMemo(() => Object.fromEntries(Object.entries(request.areaSettings.characters || {}).map(([id, data]) => [id, data.nui || 0])), [request.areaSettings]);
    const missingInputs = suppliedMissing || request.missingInputs || [];
    const dataError = '';
    const viewportStyle = { zIndex: 10001 }, antiZoomStyle = { width: '100%', height: '100%' };
    const setRecognitionOpen = (kind) => { onClose(); window.dispatchEvent(new CustomEvent('open-account-import', { detail: { kind: typeof kind === 'string' ? kind : undefined } })); };
    const owned = useMemo(() => prepared ? prepared.runtime.ownedEventCards(cards, collection.value) : [], [prepared, cards, collection.value]);
    const eligibleOwned = useMemo(() => { const excluded = new Set(excludedCardIds); return owned.filter(card => !excluded.has(String(card.id))); }, [owned, excludedCardIds]);
    const availableCharacters = useMemo(() => new Set(eligibleOwned.map(cardCharacterId)), [eligibleOwned]);
    const cardsById = useMemo(() => new Map(cards.map(card => [Number(card.id), card])), [cards]);

    const setOverrides = action => {
        const previous = overridesRef.current, next = typeof action === 'function' ? action(previous) : action;
        overridesRef.current = next;
        setOverridesState(next);
        const nextSettings = resolveEventDeckSettings(next);
        writeJsonStorage('ebc_recommendation_leaders', { leaderCharacterId: next.leaderCharacterId || '', subLeaderCharacterId: next.subLeaderCharacterId || '' });
        writeJsonStorage('ebc_recommendation_controls', resolveEventDeckControls(next));
        writeJsonStorage('ebc_recommendation_excluded_cards', normalizeExcludedCardIds(next.excludedCardIds));
        writeJsonStorage('ebc_recommendation_settings', Object.fromEntries(NUMBER_FIELDS.map(([key]) => [key, nextSettings[key]])));
        if (nextSettings.supportBonus !== resolveEventDeckSettings(previous).supportBonus) onSupportBonusChange?.(nextSettings.supportBonus);
        if (AREA_FIELDS.some(key => JSON.stringify(previous[key]) !== JSON.stringify(next[key]))) {
            const area = simulatorAreaFromRecommendation(nextSettings, request.areaSettings, account.area.effects, nui);
            onAreaChange?.(area, JSON.stringify(previous.characterRanks) !== JSON.stringify(next.characterRanks));
        }
    };
    useEffect(() => {
        if (importRequired) return undefined;
        let cancelled = false;
        setError(''); setStage('데이터를 불러오는 중');
        Promise.all([loadRecognitionState(), loadDeckRecommendationInput(request)]).then(([runtime, input]) => {
            if (cancelled) return;
            let effects = {};
            try { effects = runtime.AREA_STORAGE.read().effects || {}; } catch { /* Active simulator inputs remain available. */ }
            setPrepared({ runtime, input, effects });
        }).catch(() => { if (!cancelled) setError('추천덱 데이터를 불러오지 못했어요.'); });
        return () => { cancelled = true; };
    }, [request, retry, importRequired]);
    const calculationInput = useMemo(() => importRequired || !prepared || view !== 'results' ? null : ({ ...prepared.input,
        settings, areaEffects: prepared.effects, nui, eventControls: controls, supportBonus: settings.supportBonus,
        excludedCardIds, leaderCharacterId: controls.leaderCharacterId, subLeaderCharacterId: controls.subLeaderCharacterId }),
    [importRequired, prepared, view, settings, nui, controls, excludedCardIds]);
    const signature = useMemo(() => calculationInput ? JSON.stringify(calculationInput) : '', [calculationInput]);
    useEffect(() => {
        if (!calculationInput) return undefined;
        if (completed.current?.signature === signature) { setResult(completed.current.result); setError(''); setStage(''); return undefined; }
        if (availableCharacters.size < 5) { setResult({ decks: [], isWorldLink: calculationInput.eventControls.eventAttribute === 'wl' }); setStage(''); return undefined; }
        let cancelled = false, worker;
        setResult(null); setError(''); setStage('보유 카드로 덱을 비교하는 중');
        const timer = window.setTimeout(() => {
            try {
                worker = prepared.runtime.createEventDeckWorker();
                worker.onmessage = ({ data }) => {
                    if (cancelled) return;
                    if (data.stage) { setStage(data.stage === 'score' ? '엔비 점수를 계산하는 중' : '보유 카드로 덱을 비교하는 중'); return; }
                    if (data.error) setError(data.error);
                    else { completed.current = { signature, result: data.result }; setResult(data.result); }
                    setStage(''); worker.terminate();
                };
                worker.onerror = () => { if (!cancelled) { setError('덱을 계산하지 못했어요. 다시 시도해주세요.'); setStage(''); } worker.terminate(); };
                worker.postMessage(calculationInput);
            } catch { if (!cancelled) { setError('이 브라우저에서는 덱 계산을 시작하지 못했어요.'); setStage(''); } }
        }, completed.current ? 150 : 0);
        return () => { cancelled = true; window.clearTimeout(timer); worker?.terminate(); };
    }, [calculationInput, signature, availableCharacters.size, prepared]);
    const toggleExcluded = id => {
        setOverrides(old => { const ids = toggleExcludedCard(old.excludedCardIds, id); return { ...clearUnavailableLeaders(old, owned, ids), excludedCardIds: ids }; });
        setResult(null); completed.current = null;
    };
    const retryAll = () => { completed.current = null; setRetry(value => value + 1); };
    const applyDeck = deck => onApply({ ...deck, supportBonus: settings.supportBonus }, cards, {
        eventOverride: simulatorEventFromRecommendation(controls, event, prepared.input.masters, request.eventOverride),
        isWorldLink: (controls.eventAttribute || (event.eventType === 'world_bloom' ? 'wl' : '')) === 'wl' });
    return createPortal(<div style={viewportStyle} className="calculator-event-deck"><div style={antiZoomStyle} className="event-deck-overlay" onClick={e => { if (e.target === e.currentTarget)
        onClose(); }}>
        <section className="event-deck-dialog" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="event-deck-title" tabIndex={-1}>
            <header className="event-deck-header"><div className="event-deck-header-content"><div className="event-deck-heading-row"><h2 id="event-deck-title">{tr(view === 'excluded' ? '미육성 카드' : view === 'areaBatch' ? '에어리어 일괄 적용' : view === 'settings' ? '에어리어' : '이벤트 최적덱')}</h2>
                {view === 'results' && missingInputs.length > 0 && <div className="event-deck-missing" role="status" aria-label={tr('미입력 항목')}>
                    {missingInputs.map((label) => <span key={label} className="event-deck-missing-item">{tr(label)}</span>)}<span>{tr('미입력')}</span>
                </div>}</div>
                </div><FloatingModalCloseButton ref={closeRef} onClick={onClose}/></header>
            <div className="event-deck-body">
                {view !== 'results' && <ToolbarButton onClick={() => setView(view === 'areaBatch' ? 'settings' : 'results')}>{tr(view === 'areaBatch' ? '← 에어리어' : '← 추천덱')}</ToolbarButton>}
                {view === 'areaBatch' ? <EventDeckAreaBatch settings={settings} effects={account?.area.effects || {}} onApply={(update) => { setOverrides(update); setView('settings'); }}/> : view === 'settings' ? <>
                    <EventDeckAreaSettings settings={settings} effects={account?.area.effects || {}} nui={nui} onChange={setOverrides} onImport={() => setRecognitionOpen('area')} onBatch={() => setView('areaBatch')}/>
                    <div className="event-deck-settings">{NUMBER_FIELDS.map(([key, label, min, max, step]) => <label key={key}>
                        <span>{tr(label)}</span><input type="number" inputMode="decimal" min={min} max={max} step={step} value={settings[key]} onChange={e => setOverrides((old) => ({ ...old, [key]: Math.max(Number(min), Math.min(Number(max), Number(e.target.value) || 0)) }))}/></label>)}</div>
                    <ToolbarButton onClick={() => setOverrides((old) => ({ ...resolveEventDeckControls(old), excludedCardIds: old.excludedCardIds }))}>{tr('기본값으로')}</ToolbarButton>
                </> : view === 'excluded' ? <EventDeckExcludedCards cards={owned} collection={collection.value} excludedCardIds={excludedCardIds} onToggle={toggleExcluded} popupContainer={dialogRef}/> : <>
                    <EventDeckControls controls={controls} supportBonus={settings.supportBonus} event={event} masters={master?.masters} available={availableCharacters} popupContainer={dialogRef} onChange={setOverrides}/>
                    <div className="event-deck-caption"><span>{tr('멀티 엔비 5불. 캔버스 제작 기준')}</span><div className="event-deck-actions">
                        <ToolbarButton className="event-deck-import-button" appearance="solid" aria-haspopup="dialog" aria-controls="recognition-import-dialog" onClick={() => setRecognitionOpen('card')}>{tr('인겜 계정정보 불러오기')}</ToolbarButton>
                        <ToolbarButton onClick={() => setView('excluded')}>{tr('미육성 카드')}{owned.length > eligibleOwned.length ? ` ${owned.length - eligibleOwned.length}` : ''}</ToolbarButton>
                        <ToolbarButton onClick={() => setView('settings')}>{tr('에어리어/마셐')}</ToolbarButton></div></div>
                    <p className="event-deck-guide">{tr('내부치/종합력 위주 덱은 최고효율 대비 95% 이상만')}</p>
                    {dataError && <p className="event-deck-note" role="alert">{dataError}</p>}
                    {importRequired ? <div className="event-deck-empty" role="alert"><p>{t('support.recommend_import_required')}</p></div>
                : collection.status === 'conflict' ? <div className="event-deck-empty"><p>{tr('보유 정보의 다른 값을 먼저 확인해주세요.')}</p><ToolbarButton onClick={onClose}>{tr('닫기')}</ToolbarButton></div>
                : error || collection.status === 'error' || (dataError && !master) ? <div className="event-deck-empty" role="alert"><p>{tr(error || '저장된 정보를 불러오지 못했어요.')}</p><ToolbarButton onClick={retryAll}>{tr('다시 시도')}</ToolbarButton></div>
                    : !result ? <div className="event-deck-empty" role="status"><LoadingSpinner /><p>{tr(stage)}</p></div>
                        : result.decks.length === 0 ? <p className="event-deck-note">{tr('추천할 수 있는 보유 카드가 부족해요.')}</p> : <div className="event-deck-results">{result.decks.map((deck, index) => <article key={deck.recommendationId || deck.key} className="event-deck-result">
                            <div className="event-deck-result-heading"><strong className="event-deck-result-title">{deck.reasons?.length ? deck.reasons.map((reason) => tr(RECOMMENDATION_LABELS[reason])).join(' · ') : tr('추천 {n}', { n: index + 1 })}</strong><ToolbarButton onClick={() => applyDeck(deck)}>{tr('적용')}</ToolbarButton></div>
                            <div className="event-deck-line">
                            <div className="event-deck-members">{deck.members.map((member, slot) => {
                                    const card = cardsById.get(Number(member.cardId));
                                    return <div key={member.cardId}>
                                    <div className="event-deck-member-image"><CardThumbnail card={card} characterId={cardCharacterId(card)} size="100%" disableHover masterRank={member.masterRank} skillLevel={member.skillLevel}/></div>
                                    {slot < 2 && <span>{tr(slot === 0 ? '리더' : '서브')}</span>}
                                </div>;
                                })}</div>
                            <div className="event-deck-points"><strong>{format(deck.points)}<small> pt</small></strong>
                                {result.isWorldLink ? <span className="event-deck-shop-points">{tr('상점 {points}pt', { points: format(deck.shopPoints) })}</span> : <span>{tr('5불 이벤트 점수')}</span>}</div>
                            </div>
                            <div className="event-deck-numbers"><strong className="event-deck-power" aria-label={tr('종합력 {value}', { value: format(deck.power) })}>{format(deck.power)}</strong><span className="event-deck-stat-divider">/</span>
                                <strong className="event-deck-bonus" aria-label={tr('이벤트 보너스 {value}%', { value: Number(deck.bonus.toFixed(1)) })}>{Number(deck.bonus.toFixed(1))}%</strong>
                                <span className="event-deck-internal">{tr('내부치')} <strong>{Number(deck.internal.toFixed(1))}%</strong></span>{deck.reasons?.includes('leaderSkill') && <span>{tr('리더 스킬')} <strong>{deck.leaderSkill}%</strong></span>}</div>
                        </article>)}</div>}
                </>}
            </div>
        </section>
    </div></div>, document.body);
}

