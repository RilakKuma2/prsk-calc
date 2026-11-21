// Adapted from sekai-statics/src/features/eventDeck/EventDeckControls.tsx for the calculator.
import CardFilterBar from './common/CardFilterBar';
import CustomDropdown from './common/CustomDropdown';
import SmartImage from './common/SmartImage';
import ToolbarButton from './common/ToolbarButton';
import { characterMapping, getCharacterNameById } from './characterMapping.js';
import { areaImage, areaLabel } from './metadata';
import { EVENT_DECK_EVENT_ATTRIBUTES, EVENT_DECK_EVENT_UNITS, EVENT_DECK_ORIGINAL_UNITS, changeEventDeckAttribute, changeEventDeckUnit, toggleEventDeckCharacter } from './settings.js';
import { eventDeckEventContext } from './eventSettings.js';
import EventDeckSupportInputs from './EventDeckSupportInputs';
import { useEventDeckText } from './i18n';
const TEXT_OPTIONS = { wl: 'WL', memories: '총집편', mix: '스까' };
export default function EventDeckControls({ controls, supportBonus, event, masters, available, popupContainer, onChange }) {
    const { tr, name } = useEventDeckText();
    const context = eventDeckEventContext(event, masters, controls);
    const change = (key, value) => onChange((old) => ({ ...old, [key]: value }));
    const selectedOrder = (controls.eventCharacterOrder || []).filter((id) => !context.isWorldLink || Number(id) <= 20);
    const characterImage = (id) => `/assets/characters/${String(id).padStart(2, '0')}.webp`;
    const icon = (kind, value, auto = false) => <span className={`event-deck-option event-deck-option--${kind}`}>
        {TEXT_OPTIONS[value] ? <span>{tr(TEXT_OPTIONS[value])}</span>
            : value ? <img src={areaImage(`${kind}:${value}`)} alt={tr(areaLabel(`${kind}:${value}`))}/> : <span>{tr(kind === 'unit' ? '현재 인선' : '자동')}</span>}
        {auto && (value || kind === 'unit') && <small>{tr('자동')}</small>}
    </span>;
    return <>
        <div className="event-deck-fixed">{[['leaderCharacterId', tr('리더'), controls.subLeaderCharacterId], ['subLeaderCharacterId', tr('서브리더'), controls.leaderCharacterId]].map(([key, label, excluded]) => <CardFilterBar key={key} characterOnly singleCharacter characterLabel={label} popupContainer={popupContainer} selectedChars={controls[key] ? [getCharacterNameById(Number(controls[key]))] : []} disabledCharacters={Array.from({ length: 26 }, (_, i) => i + 1).filter(id => !available.has(id) || String(id) === excluded).map(getCharacterNameById)} setSelectedChars={(names) => change(key, names.length ? String(Number(characterMapping[names[0]]?.id)) : '')}/>)}
            <ToolbarButton className="event-deck-leaders-reset" aria-label={tr('리더·서브리더 초기화')} disabled={!controls.leaderCharacterId && !controls.subLeaderCharacterId} onClick={() => onChange((old) => ({ ...old, leaderCharacterId: '', subLeaderCharacterId: '' }))}>{tr('초기화')}</ToolbarButton>
        </div>
        <div className="event-deck-event-controls">
            <label><span>{tr('이벤트 속성')}</span><CustomDropdown value={controls.eventAttribute} onChange={value => onChange((old) => changeEventDeckAttribute(old, value))} ariaLabel={tr('이벤트 속성')} options={[{ value: '', label: icon('attribute', context.actualAttribute, true) }, ...EVENT_DECK_EVENT_ATTRIBUTES.map(value => ({ value, label: icon('attribute', value) }))]}/></label>
            <label><span>{tr('이벤트 유닛')}</span><CustomDropdown value={controls.eventUnit} onChange={value => onChange((old) => changeEventDeckUnit(old, value))} ariaLabel={tr('이벤트 유닛')} options={[{ value: '', label: icon('unit', context.actualUnit, true) }, ...EVENT_DECK_EVENT_UNITS.filter(value => value !== 'vs' || context.isMemories || controls.eventUnit === 'vs').map(value => ({ value, label: icon('unit', value) }))]}/></label>
        </div>
        {controls.eventUnit === 'mix' && <div className="event-deck-mix">
            <div className="event-deck-mix-heading"><span>{tr('이벤트 인선')}</span><span>{selectedOrder.length}/5</span></div>
            <div className="event-deck-mix-characters" role="group" aria-label={tr('스까 이벤트 인선')}>
                {Array.from({ length: 26 }, (_, i) => i + 1).map(id => <button key={id} type="button" disabled={context.isWorldLink && id > 20} aria-label={name(getCharacterNameById(id))} title={name(getCharacterNameById(id))} aria-pressed={selectedOrder.includes(String(id))} onClick={() => onChange((old) => toggleEventDeckCharacter(old, id))}>
                    <SmartImage src={characterImage(id)} alt=""/>
                </button>)}
            </div>
            {selectedOrder.filter((id) => Number(id) > 20).map((id) => <div key={id} className="event-deck-mix-vs">
                <SmartImage src={characterImage(Number(id))} alt={name(getCharacterNameById(Number(id)))}/>
                <CustomDropdown value={controls.eventCharacters[id]} ariaLabel={tr('{name} 참가 유닛', { name: name(getCharacterNameById(Number(id))) })} onChange={unit => onChange((old) => ({ ...old, eventCharacters: { ...old.eventCharacters, [id]: unit } }))} options={EVENT_DECK_ORIGINAL_UNITS.map(value => ({ value, label: icon('unit', value) }))}/>
            </div>)}
        </div>}
        {context.isWorldLink && <EventDeckSupportInputs value={supportBonus} onChange={value => onChange((old) => ({ ...old, supportBonus: value }))}/>}
    </>;
}
