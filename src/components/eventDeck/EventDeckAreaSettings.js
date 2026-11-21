// Adapted from sekai-statics/src/features/eventDeck/EventDeckAreaSettings.tsx for the calculator.
import { useEffect, useState } from 'react';
import ToolbarButton from './common/ToolbarButton';
import SubTabSelector from './common/SubTabSelector';
import { areaImage, areaLabel } from './metadata';
import { EVENT_DECK_UNITS, EVENT_DECK_ATTRIBUTES, eventDeckAreaValue, eventDeckCommonBonus, eventDeckGate, eventDeckRank, eventDeckNui, batchEventDeckAreas } from './settings.js';
import './EventDeckAreaSettings.css';
import { useEventDeckText } from './i18n';
export function EventDeckNumber({ value, onChange, label, max = 100, step = .1, suffix = '%', readOnly = false }) {
    const [text, setText] = useState(String(value));
    useEffect(() => setText(String(value)), [value]);
    return <span className="event-area-number"><input type="number" inputMode={step === 1 ? 'numeric' : 'decimal'} min="0" max={max} step={step} value={text} aria-label={label} readOnly={readOnly} onFocus={e => e.target.select()} onChange={readOnly ? undefined : e => { const raw = e.target.value; setText(raw); if (raw !== '' && Number.isFinite(Number(raw)))
        onChange(Math.max(0, Math.min(max, Number(raw)))); }} onBlur={() => setText(String(value))}/><b>{suffix}</b></span>;
}
export default function EventDeckAreaSettings({ settings, effects, nui, onChange, onImport, onBatch }) {
    const { tr, name: displayName } = useEventDeckText();
    const label = key => key.startsWith('character:') ? displayName(areaLabel(key)) : tr(areaLabel(key));
    const [tab, setTab] = useState('area');
    const patch = (field, key, value) => onChange((old) => ({ ...old, [field]: { ...old[field], [key]: value } }));
    const area = (key) => eventDeckAreaValue(settings, effects, key);
    const common = eventDeckCommonBonus(settings, effects);
    return <div className="event-area-settings">
        <div className="event-area-toolbar"><ToolbarButton className="event-deck-import-button" appearance="solid" onClick={onImport} aria-haspopup="dialog" aria-controls="recognition-import-dialog">{tr('인겜 계정정보 불러오기')}</ToolbarButton>
            <ToolbarButton onClick={onBatch}>{tr('일괄 적용')}</ToolbarButton></div>
        <div className="event-area-top"><label>{tr('칭호 종합력')}<EventDeckNumber value={settings.titlePower} label={tr('칭호 종합력')} max={10000} step={1} suffix="" onChange={(value) => onChange((old) => ({ ...old, titlePower: value }))}/></label>
            <label className="event-area-use-saved"><input type="checkbox" checked={settings.useStoredAreas} onChange={e => onChange((old) => ({ ...old, useStoredAreas: e.target.checked }))}/>{tr('인겜 저장값 사용')}</label></div>
        <section><h3>{tr('유닛 효과')}</h3>
            <div className="event-area-unit-head" aria-hidden="true"><span /><span>{tr('에어리어')}</span><span>{tr('게이트')}</span></div>
            <div className="event-area-units">{EVENT_DECK_UNITS.map(unit => <div className="event-area-unit" key={unit}>
                <img src={areaImage(`unit:${unit}`)} alt={label(`unit:${unit}`)}/>
                <EventDeckNumber value={area(`unit:${unit}`)} label={tr('{name} 에어리어', { name: label(`unit:${unit}`) })} max={20} onChange={(value) => patch('areaOverrides', `unit:${unit}`, value)}/>
                <EventDeckNumber value={eventDeckGate(settings, unit)} label={tr('{name} 게이트 레벨', { name: label(`unit:${unit}`) })} max={70} step={1} suffix="Lv." onChange={(value) => patch('gateLevels', unit, value)}/>
            </div>)}</div>
        </section>
        <section><h3>{tr('공용 에어리어')}</h3><div className="event-area-common">
            <label>{tr('복수 유닛 편성 효과')}<EventDeckNumber value={common} label={tr('공용 에어리어')} max={20} onChange={(value) => onChange((old) => ({ ...old,
            commonBonus: value, multiUnitBonus: value, areaOverrides: { ...old.areaOverrides, multiUnit: value } }))}/></label>
        </div></section>
        <section><h3>{tr('타입 효과')}</h3><div className="event-area-attributes">{EVENT_DECK_ATTRIBUTES.map(attr => <div className="event-area-attribute" key={attr}>
            <img src={areaImage(`attribute:${attr}`)} alt={label(`attribute:${attr}`)}/>
            <EventDeckNumber value={area(`attribute:${attr}`)} label={tr('{name} 에어리어', { name: label(`attribute:${attr}`) })} max={20} onChange={(value) => patch('areaOverrides', `attribute:${attr}`, value)}/>
        </div>)}</div></section>
        <section><div className="event-area-character-head"><SubTabSelector tabs={[{ value: 'area', label: tr('에어리어') }, { value: 'nui', label: tr('누이') }, { value: 'rank', label: tr('캐랭') }]} activeTab={tab} onTabChange={setTab} scrollToTopOnChange={false}/>{tab === 'area' && <span className="event-deck-note">{tr('공용 효과 포함')}</span>}{tab === 'nui' && <ToolbarButton onClick={() => onChange((old) => ({ ...old, nuiOverrides: {} }))}>{tr('보유값 적용')}</ToolbarButton>}</div>
            <div className="event-area-characters">{Array.from({ length: 26 }, (_, i) => i + 1).map(id => {
            const name = label(`character:${id}`);
            const value = tab === 'area' ? +(area(`character:${id}`) + common).toFixed(6) : tab === 'nui' ? eventDeckNui(settings, nui, id) : eventDeckRank(settings, id);
            return <div className="event-area-character" key={id}><img src={areaImage(`character:${id}`)} alt={name}/>
                    <EventDeckNumber value={value} label={tr(tab === 'area' ? '{name} 에어리어' : tab === 'nui' ? '{name} 누이 보너스' : '{name} 캐릭터 랭크', { name })} max={tab === 'area' ? 200 : tab === 'nui' ? 10 : 1000} step={tab === 'rank' ? 1 : .1} suffix={tab === 'rank' ? '' : '%'} onChange={(value) => tab === 'area' ? patch('areaOverrides', `character:${id}`, Math.max(0, +(value - common).toFixed(6))) : patch(tab === 'nui' ? 'nuiOverrides' : 'characterRanks', String(id), value)}/>
                </div>;
        })}</div>
        </section>
    </div>;
}
export function EventDeckAreaBatch({ settings, effects = {}, onApply }) {
    const { tr } = useEventDeckText();
    const common = eventDeckCommonBonus(settings, effects);
    const [draft, setDraft] = useState({ unitArea: settings.unitArea, gateLevel: settings.gateLevel,
        attributeArea: settings.attributeArea, characterArea: settings.characterArea + common, characterRank: settings.characterRank, characterNui: '' });
    const rows = [['unitArea', '유닛 에어리어', 20, .1, '%'], ['gateLevel', '게이트', 70, 1, 'Lv.'],
        ['attributeArea', '타입 에어리어', 20, .1, '%'], ['characterArea', '캐릭터 에어리어', 40, .1, '%'], ['characterRank', '캐랭', 1000, 1, '']];
    return <div className="event-area-batch"><p className="event-deck-note">{tr('모든 유닛·타입·캐릭터에 같은 수치를 적용해요. 캐릭터 값은 공용 효과를 포함해요.')}</p>
        {rows.map(([key, label, max, step, suffix]) => <label key={key}><span>{tr(label)}</span><EventDeckNumber value={draft[key]} label={tr('일괄 {name}', { name: tr(label) })} max={max} step={step} suffix={suffix} onChange={(value) => setDraft(old => ({ ...old, [key]: value }))}/></label>)}
        <div className="event-area-batch-row"><span>{tr('누이 보너스')}</span><div className="event-area-batch-nui"><label><input type="checkbox" checked={draft.characterNui === ''} onChange={e => setDraft(old => ({ ...old, characterNui: e.target.checked ? '' : 0 }))}/>{tr('보유값 자동')}</label>
            {draft.characterNui !== '' && <EventDeckNumber value={draft.characterNui} label={tr('일괄 누이 보너스')} max={10} onChange={(value) => setDraft(old => ({ ...old, characterNui: value }))}/>}</div></div>
        <ToolbarButton appearance="solid" onClick={() => onApply((old) => batchEventDeckAreas(old, { ...draft,
            characterArea: Math.max(0, +(Number(draft.characterArea) - common).toFixed(6)) }))}>{tr('일괄 적용')}</ToolbarButton>
    </div>;
}
