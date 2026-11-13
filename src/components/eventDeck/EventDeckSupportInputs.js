// Adapted from sekai-statics/src/features/eventDeck/EventDeckSupportInputs.tsx for the calculator.
import { EventDeckNumber } from './EventDeckAreaSettings';
import { EVENT_DECK_SUPPORT_THEORY } from './settings.js';
export default function EventDeckSupportInputs({ value, onChange }) {
    return <div className="event-deck-support-inputs">
        <label><span>서폿덱 배율 <small>이론치 {EVENT_DECK_SUPPORT_THEORY}%</small></span>
            <EventDeckNumber value={value} label="서폿덱 배율" max={EVENT_DECK_SUPPORT_THEORY} onChange={onChange}/></label>
        <label><span>상점 배율</span><EventDeckNumber value={value / 2} label="서폿덱 상점 배율" max={EVENT_DECK_SUPPORT_THEORY / 2} readOnly/></label>
    </div>;
}
