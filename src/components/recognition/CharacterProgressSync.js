import React,{useEffect,useMemo,useRef,useState} from 'react';
import {useAccountState,useAuth,AccountStateConflictDialog} from '../../login';
import {readStorageItem} from '../../utils/safeStorage';
import {loadRecognitionState,CHARACTER_PROGRESS_KEY,RECOGNITION_UPDATED,pendingCharacterProgress,projectRecognizedCharacters,markCharacterProgressProjected} from '../../utils/recognitionImport';
import { useUiText } from '../../utils/uiText';

function ProgressState({runtime,paused,onProgress,localPollMs}){
    const tx=useUiText();
    const {user}=useAuth(),callback=useRef(onProgress);callback.current=onProgress;
    const storage=useMemo(()=>({...runtime.CHARACTER_PROGRESS_STORAGE,write:value=>{if(JSON.stringify(runtime.CHARACTER_PROGRESS_STORAGE.read())!==JSON.stringify(value))runtime.CHARACTER_PROGRESS_STORAGE.write(value);}}),[runtime]);
    const sync=useAccountState({namespace:storage.namespace,storage,normalize:runtime.normalizeCharacterProgress,validate:value=>Boolean(storage.parse(value)),
        isEmpty:value=>Object.keys(value.characters).length===0,
        hasLocalOnly:(local,remote,dirty)=>dirty&&JSON.stringify(local)!==JSON.stringify(remote),
        isConflict:(local,remote,dirty)=>dirty&&Object.entries(runtime.characterProgressFields(local)).some(([key,n])=>Object.hasOwn(runtime.characterProgressFields(remote),key)&&runtime.characterProgressFields(remote)[key]!==n),
        merge:(local,remote)=>storage.apply(remote,runtime.characterProgressFields(local)),enabled:!paused,localPollMs,refreshOnFocus:true,flushOnHide:true,saveDelayMs:1000});
    const {acceptExternalSave,setValue,value}=sync;
    useEffect(()=>{const saved=e=>{if(String(e.detail?.userId||'')===String(user?.id||''))acceptExternalSave(e.detail.value,e.detail.savedValue);};const edited=()=>setValue(storage.read());window.addEventListener('character-progress-edited',edited);window.addEventListener('character-progress-recognition-saved',saved);return()=>{window.removeEventListener('character-progress-recognition-saved',saved);window.removeEventListener('character-progress-edited',edited);};},[user?.id,acceptExternalSave,setValue,storage]);
    useEffect(()=>{
        if(paused||!value||!Object.keys(value.characters).length||!['ready','local-only'].includes(sync.status))return;
        const fields=pendingCharacterProgress(value),entries=Object.keys(fields).length?projectRecognizedCharacters(value,fields):{};
        callback.current(value,fields,entries);
        if(Object.keys(fields).length){markCharacterProgressProjected(value,fields);window.dispatchEvent(new CustomEvent(RECOGNITION_UPDATED,{detail:{kind:'rankDetail'}}));}
    },[paused,value,sync.status]);
    return <AccountStateConflictDialog open={Boolean(sync.conflict)} title={tx('캐랭 · 챌라 인식 정보')} localSummary={tx('이 브라우저')} remoteSummary={tx('계정')} busy={sync.status==='saving'} onChoose={sync.resolveConflict}/>;
}
export default function CharacterProgressSync(props){
    const {user}=useAuth(),[runtime,setRuntime]=useState(null),[active,setActive]=useState(()=>Boolean(readStorageItem(CHARACTER_PROGRESS_KEY)));
    useEffect(()=>{let live=true;const load=()=>{setActive(true);loadRecognitionState().then(r=>{if(live)setRuntime(r);}).catch(()=>{});};if(active||user?.id)load();window.addEventListener('character-progress-edited',load);window.addEventListener('character-progress-recognition-saved',load);return()=>{live=false;window.removeEventListener('character-progress-recognition-saved',load);window.removeEventListener('character-progress-edited',load);};},[active,user?.id]);
    return runtime?<ProgressState {...props} runtime={runtime}/>:null;
}
