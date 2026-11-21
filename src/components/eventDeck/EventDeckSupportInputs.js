// Adapted from sekai-statics/src/features/eventDeck/EventDeckSupportInputs.tsx for the calculator.
import { EventDeckNumber } from './EventDeckAreaSettings';
import { EVENT_DECK_SUPPORT_THEORY } from './settings.js';
import { useEventDeckText } from './i18n';
export default function EventDeckSupportInputs({ value, onChange }) {
    const { tr } = useEventDeckText();
    return <div className="event-deck-support-inputs">
        <label><span>{tr('서폿덱 배율')} <small>{tr('이론치 {value}%', { value: EVENT_DECK_SUPPORT_THEORY })}</small></span>
            <EventDeckNumber value={value} label={tr('서폿덱 배율')} max={EVENT_DECK_SUPPORT_THEORY} onChange={onChange}/></label>
        <label><span>{tr('상점 배율')}</span><EventDeckNumber value={value / 2} label={tr('서폿덱 상점 배율')} max={EVENT_DECK_SUPPORT_THEORY / 2} readOnly/></label>
    </div>;
}
