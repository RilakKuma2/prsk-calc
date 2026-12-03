import { readJsonStorage,readStorageItem,writeJsonStorage } from './safeStorage';
import { CHALLENGE_PRESETS,createChallengeProfiles,mirrorActiveChallengePreset } from './challengeProfiles';
import { projectAreaEffects,markSimulatorRanksEntered } from './simulatorArea';
import { uiText } from './uiText';

export const RECOGNITION_CHANNEL='sekai-recognition-v1';
export const RECOGNITION_UPDATED='calc-recognition-imported';
export const CARD_COLLECTION_KEY='sekai-card-collection-v1';
let statePromise;
export function loadRecognitionState() {
    if(!statePromise)statePromise=(async()=>{
        const base=process.env.PUBLIC_URL||'';
        const response=await fetch(`${base}/recognition/import-manifest.json`,{cache:'no-cache'});
        if(!response.ok)throw Error(uiText('불러오기 화면을 준비하지 못했어요. 새로고침 후 다시 시도해주세요.'));
        const manifest=await response.json();
        if(manifest.version!==1||!/^\/recognition\/assets\/state-[\w-]+\.js$/.test(manifest.state))throw Error(uiText('불러오기 화면을 업데이트해주세요.'));
        // An absolute URL keeps Vite's dev server from treating this /public file as source.
        return import(/* @vite-ignore */ new URL(`${base}${manifest.state}`, window.location.href).href);
    })().catch(error=>{statePromise=null;throw error;});
    return statePromise;
}
export const validFrameMessage=(event,frame,token)=>Boolean(frame)&&event.origin===window.location.origin
    &&event.source===frame&&event.data?.channel===RECOGNITION_CHANNEL&&event.data.token===token;

export function readCalculatorCards(runtime,fields) {
    const value=runtime.CARD_STORAGE.read(),details={...value.cardDetails};
    const ids=new Set(Object.keys(fields).map(key=>JSON.parse(key)[0]));
    for(const id of ids){
        const saved=readJsonStorage(`ebc_card_stats_${id}`,{});
        details[id]={...details[id],...saved};
    }
    return runtime.normalizeCards({...value,cardDetails:details});
}
export function projectRecognizedCards(value,fields) {
    const ids=new Set(Object.keys(fields).map(key=>JSON.parse(key)[0])),owned=new Set(value.ownedCardIds);
    const details={};
    for(const id of ids)if(owned.has(id)&&value.cardDetails[id]){
        details[id]=value.cardDetails[id];
        if(!writeJsonStorage(`ebc_card_stats_${id}`,{...readJsonStorage(`ebc_card_stats_${id}`,{}),...details[id]}))throw Error(uiText('덱의 카드 수치를 저장하지 못했어요. 브라우저 저장 공간을 확인해주세요.'));
    }
    for(const key of ['ebc_main_deck_slots','ebc_preset_1','ebc_preset_2','ebc_preset_3']){
        const slots=readJsonStorage(key,null);
        if(!Array.isArray(slots))continue;
        const next=slots.map(slot=>slot?.card&&details[String(slot.card.id)]?{...slot,...details[String(slot.card.id)]}:slot);
        if(JSON.stringify(next)!==JSON.stringify(slots)&&!writeJsonStorage(key,next))throw Error(uiText('덱 프리셋을 저장하지 못했어요.'));
    }
}
export function projectRecognizedNui(snapshot, manifest, nuiBonuses) {
    const owned = snapshot.presets[snapshot.currentPreset]?.ownedFixtures || {};
    const entries = manifest?.entries.filter(entry => owned[entry.fixtureId]) || [];
    const known = new Set(entries.flatMap(entry => (entry.bonuses || []).map(bonus => Number(bonus.characterId))));
    const selected = readStorageItem('ebc_active_area_preset', '1');
    const presets = ['1', '2', '3'];
    const active = presets.includes(selected) ? selected : '1';
    const bonuses = entries.length ? nuiBonuses(entries, manifest.bonusRules) : [];
    for (const preset of presets) {
        const key = `ebc_area_preset_${preset}`;
        const settings = readJsonStorage(key, {}), characters = { ...settings.characters };
        for (const [id, character] of Object.entries(characters)) {
            const source = character?.nuiFromRecognition;
            if (source && (preset === active || source === snapshot.currentPreset) && !known.has(Number(id))) {
                const updated = { ...character, nui: 0 };
                delete updated.nuiFromRecognition;
                characters[id] = updated;
            }
        }
        if (preset === active) {
            for (const bonus of bonuses) {
                if (known.has(Number(bonus.characterId))) {
                    characters[bonus.characterId] = { ...characters[bonus.characterId], nui: bonus.percent, nuiFromRecognition: snapshot.currentPreset };
                }
            }
        }
        if (JSON.stringify(characters) !== JSON.stringify(settings.characters || {})
            && !writeJsonStorage(key, { ...settings, characters })) throw Error(uiText('누이구루미 보너스를 저장하지 못했어요.'));
    }
}

export function projectRecognizedAreas(value, fields) {
    const num = readStorageItem('ebc_active_area_preset', '1'), preset = ['1', '2', '3'].includes(num) ? num : '1';
    const settings = readJsonStorage(`ebc_area_preset_${preset}`, {});
    const effects = Object.fromEntries(Object.keys(fields).map(field => JSON.parse(field)[0]).filter(key => Number.isFinite(value.effects?.[key])).map(key => [key, value.effects[key]]));
    const next = projectAreaEffects(settings, effects);
    if (!writeJsonStorage(`ebc_area_preset_${preset}`, next)) throw Error(uiText('에어리어 수치를 저장하지 못했어요.'));
}

export const CHARACTER_PROGRESS_KEY='sekai-game-character-progress-v1';
export function readCalculatorProgress(runtime,fields,surveyData={}) {
    const value=runtime.CHARACTER_PROGRESS_STORAGE.read();
    const num=readStorageItem('ebc_active_area_preset','1'),area=readJsonStorage(`ebc_area_preset_${['1','2','3'].includes(num)?num:'1'}`,{});
    const inputs=readJsonStorage('charRankInputs',{});
    const profiles=createChallengeProfiles(surveyData),baselines=readJsonStorage('charRankImported',{});
    for(const key of Object.keys(fields)){
        const [id,field]=JSON.parse(key),character=profiles.characters[id];
        const baseline=baselines[id];
        const raw=field==='rank'?area.characters?.[id]?.rank:field==='stage'?character?.presets?.[character.currentPreset]?.currentStage??inputs[id]?.challenge_stage:field==='detailRank'?baseline?.rank:field==='rankExp'?baseline?.rankExp:inputs[id]?.[field];
        if(raw==null||raw==='')continue;
        const n=Number(raw);
        if(Number.isInteger(n)&&n>=(['rank','detailRank'].includes(field)?1:0)&&n<=(['rank','detailRank','stage'].includes(field)?1000:field==='rankExp'?10:999999999))(value.characters[id]??={})[field]=n;
    }
    return value;
}
export function applyRecognizedChallengeProgress(surveyData,value,fields) {
    const profiles=createChallengeProfiles(surveyData);
    let changed=false;
    for(const key of Object.keys(fields)){
        const [id,field]=JSON.parse(key),stage=value.characters?.[id]?.stage;
        if(field!=='stage'||!Number.isInteger(stage))continue;
        const character=profiles.characters[id]||{currentPreset:'P1',presets:{P1:{},P2:{},P3:{}}};
        profiles.characters[id]={...character,presets:Object.fromEntries(CHALLENGE_PRESETS.map(p=>[p,{...character.presets[p],currentStage:String(stage)}]))};
        changed=true;
    }
    return changed?mirrorActiveChallengePreset(surveyData,profiles):surveyData;
}
export function projectRecognizedCharacters(value,fields) {
    const num=readStorageItem('ebc_active_area_preset','1'),areaKey=`ebc_area_preset_${['1','2','3'].includes(num)?num:'1'}`;
    const area=readJsonStorage(areaKey,{}),characters={...area.characters},inputs={...readJsonStorage('charRankInputs',{})},baselines={...readJsonStorage('charRankImported',{})},changed={},detailIds=new Set(),reconciledIds=new Set();
    let ranks=false,stages=false,baselineChanged=false;
    for(const key of Object.keys(fields)){
        const [id,field]=JSON.parse(key),n=value.characters?.[id]?.[field];
        if(!Number.isInteger(n))continue;
        if(field==='rank'){characters[id]={...characters[id],rank:n};ranks=true;}
        else if(field==='stage'){inputs[id]={...inputs[id],challenge_stage:n};stages=true;}
        else if(['detailRank','rankExp'].includes(field))detailIds.add(id);
        else {inputs[id]={...inputs[id],[field]:n};stages=true;if(field==='etc')reconciledIds.add(id);}
        const missionField=field==='stage'?'challenge_stage':field;
        if(!['rank','detailRank','rankExp'].includes(field)&&baselines[id]&&!Object.hasOwn(baselines[id].inputs||{},missionField)){
            baselines[id]={...baselines[id],inputs:{...baselines[id].inputs,[missionField]:n}};baselineChanged=true;
        }
    }
    if(ranks){changed[areaKey]=JSON.stringify({...area,characters});markSimulatorRanksEntered(['1','2','3'].includes(num)?num:'1');}
    if(stages)changed.charRankInputs=JSON.stringify(inputs);
    for(const id of detailIds){
        const data=value.characters[id];
        if(Number.isInteger(data.detailRank)&&Number.isInteger(data.rankExp))baselines[id]={rank:data.detailRank,rankExp:data.rankExp,inputs:{...inputs[id]},...(reconciledIds.has(id)?{reconciled:true}:{})};
    }
    for(const id of reconciledIds)if(baselines[id]){baselines[id]={...baselines[id],reconciled:true};baselineChanged=true;}
    if(detailIds.size||baselineChanged)changed.charRankImported=JSON.stringify(baselines);
    for(const [key,text]of Object.entries(changed))if(!writeJsonStorage(key,JSON.parse(text)))throw Error(uiText('캐랭·챌라 수치를 저장하지 못했어요.'));
    return changed;
}

const PROGRESS_PROJECTED_KEY='calc-character-progress-projected-v1';
export function pendingCharacterProgress(value) {
    const previous=readJsonStorage(PROGRESS_PROJECTED_KEY,{characters:{}}),fields={};
    const inputs=readJsonStorage('charRankInputs',{}),baselines=readJsonStorage('charRankImported',{}),preset=readStorageItem('ebc_active_area_preset','1'),area=readJsonStorage(`ebc_area_preset_${['1','2','3'].includes(preset)?preset:'1'}`,{});
    for(const [id,data]of Object.entries(value.characters||{}))for(const [field,n]of Object.entries(data)){
        const target=field==='rank'?area.characters?.[id]?.rank:field==='stage'?inputs[id]?.challenge_stage:field==='detailRank'?baselines[id]?.rank:field==='rankExp'?baselines[id]?.rankExp:inputs[id]?.[field];
        if(previous.characters?.[id]?.[field]!==n||target==null||target==='')fields[JSON.stringify([id,field])]=n;
    }
    return fields;
}
export function markCharacterProgressProjected(value,fields) {
    const previous=readJsonStorage(PROGRESS_PROJECTED_KEY,{characters:{}}),characters={...previous.characters};
    for(const key of Object.keys(fields)){const [id,field]=JSON.parse(key);characters[id]={...characters[id],[field]:value.characters[id][field]};}
    if(!writeJsonStorage(PROGRESS_PROJECTED_KEY,{schemaVersion:1,characters}))throw Error(uiText('인식 반영 기록을 저장하지 못했어요.'));
}
export function applyMissingChallengeProgress(surveyData,value) {
    const profiles=createChallengeProfiles(surveyData),fields={};
    for(const [id,data]of Object.entries(value.characters||{})){
        const character=profiles.characters[id],stage=character?.presets?.[character.currentPreset]?.currentStage;
        if(Number.isInteger(data.stage)&&(stage==null||stage===''))fields[JSON.stringify([id,'stage'])]=data.stage;
    }
    return Object.keys(fields).length?applyRecognizedChallengeProgress(surveyData,value,fields):surveyData;
}

export function synchronizeChallengeStage(characterId,stage) {
    const id=String(characterId),n=Number(stage);
    if(stage===''||!/^([1-9]|1\d|2[0-6])$/.test(id)||!Number.isInteger(n)||n<0||n>1000)return {};
    const inputs=readJsonStorage('charRankInputs',{}),changed={};
    if(Number(inputs[id]?.challenge_stage)!==n){const next={...inputs,[id]:{...inputs[id],challenge_stage:n}};if(!writeJsonStorage('charRankInputs',next))throw Error(uiText('챌라 스테이지를 저장하지 못했어요.'));changed.charRankInputs=JSON.stringify(next);}
    const value=readJsonStorage(CHARACTER_PROGRESS_KEY,{schemaVersion:1,characters:{}});
    if(value.characters?.[id]?.stage!==n){const next={schemaVersion:1,characters:{...value.characters,[id]:{...value.characters?.[id],stage:n}}};if(!writeJsonStorage(CHARACTER_PROGRESS_KEY,next)||!writeJsonStorage(`${CHARACTER_PROGRESS_KEY}:dirty`,1))throw Error(uiText('챌라 스테이지를 저장하지 못했어요.'));window.dispatchEvent(new CustomEvent('character-progress-edited'));}
    return changed;
}
