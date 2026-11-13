import { cardCharacterId } from './settings';
import { getCharacterNameById } from './characterMapping';

export const filterOptions = { ATTRIBUTES: [
    { value: 'cool', label: '쿨' }, { value: 'pure', label: '퓨어' }, { value: 'mysterious', label: '미스테리어스' },
    { value: 'happy', label: '해피' }, { value: 'cute', label: '큐트' },
] };
export const applyCardFilters = (cards, characters, _units, _types, _rarities, attributes) => cards.filter(card =>
    (!characters.length || characters.includes(getCharacterNameById(cardCharacterId(card))))
    && (!attributes.length || attributes.includes(card.attribute || card.attr)));
