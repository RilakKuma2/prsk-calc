import { getCharacterNameById } from './characterMapping';

const base = process.env.PUBLIC_URL || '';
const logoFiles = { vs: 'Virtualsingerlogo.webp', leoneed: 'Lnlogo.webp', mmj: 'MMJlogo.webp', vbs: 'VBSlogo.webp', wxs: 'WxSlogo.webp', niigo: '25jilogo.webp' };
export const unitLogoByKey = Object.fromEntries(Object.entries(logoFiles).map(([key, file]) => [key, `${base}/assets/event/units/${file}`]));
export const unitLogos = Object.fromEntries(['Leo/need', 'MORE MORE JUMP！', 'Vivid BAD SQUAD', 'ワンダーランズ×ショウタイム', '25時、ナイトコードで。', 'バーチャル・シンガー', 'original_vs']
    .map((key, index) => [key, unitLogoByKey[['leoneed', 'mmj', 'vbs', 'wxs', 'niigo', 'vs', 'vs'][index]]]));
const labels = { vs: 'VIRTUAL SINGER', leoneed: 'Leo/need', mmj: 'MORE MORE JUMP!', vbs: 'Vivid BAD SQUAD', wxs: '원더랜즈×쇼타임', niigo: '25시, 나이트코드에서.', cool: '쿨', pure: '퓨어', mysterious: '미스테리어스', happy: '해피', cute: '큐트' };
export const areaLabel = key => { const [kind, id] = key.split(':'); return kind === 'character' ? getCharacterNameById(Number(id)) : key === 'multiUnit' ? '복수 유닛' : labels[id] || key; };
export const areaImage = key => {
    const [kind, id] = key.split(':');
    if (kind === 'unit') return unitLogoByKey[id];
    if (kind === 'attribute') return `${base}/assets/event/attributes/${id}.webp`;
    return key === 'multiUnit' ? undefined : `${base}/assets/characters/${String(id).padStart(2, '0')}.webp`;
};
