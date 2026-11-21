import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react';
import { createPortal } from 'react-dom';
import { useAuth,useUserStateApi } from '../../login';
import { useTranslation } from '../../contexts/LanguageContext';
import { useTheme } from '../../contexts/ThemeContext';
import useModalAccessibility from '../../hooks/useModalAccessibility';
import ConfirmModal from '../common/ConfirmModal';
import { loadRankMaster } from '../../utils/characterRankData';
import { readStorageItem,readJsonStorage } from '../../utils/safeStorage';
import { loadRecognitionState,readCalculatorCards,projectRecognizedCards,projectRecognizedNui,projectRecognizedAreas,readCalculatorProgress,projectRecognizedCharacters,markCharacterProgressProjected,validFrameMessage,RECOGNITION_CHANNEL,RECOGNITION_UPDATED } from '../../utils/recognitionImport';
import './AccountImport.css';
import { uiText } from '../../utils/uiText';

const IMPORT_KINDS=['card','furniture','talks','area','character','rankDetail'];
export default function AccountImportModal({onClose,preset,kind,surveyData,onCharacterProgress}){
    const {user}=useAuth(),api=useUserStateApi(),{t,language}=useTranslation(),{resolvedTheme}=useTheme();
    const frame=useRef(null),alive=useRef(true),owner=useRef(user?.id),activeUser=useRef(user?.id);activeUser.current=user?.id;
    const choices=useRef(null),modes=useRef(null),frameModes=useRef(false),saving=useRef(false),frameReady=useRef(false),[ready,setReady]=useState(false),[error,setError]=useState(''),[retry,setRetry]=useState(0);
    const dirty=useRef(false);
    const [confirmClose,setConfirmClose]=useState(false);
    const requestClose=useCallback(()=>{if(dirty.current||saving.current){setConfirmClose(true);return;}onClose();},[onClose]);
    const token=useMemo(()=>`${retry}-${Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')}`,[retry]);
    const dialog=useModalAccessibility({isOpen:true,onClose:requestClose});
    const send=useCallback(message=>frame.current?.contentWindow?.postMessage({channel:RECOGNITION_CHANNEL,token,...message},window.location.origin),[token]);
    const context=useCallback(()=>send({type:'context',preset:preset||readStorageItem('mysekai_currentPreset','P1'),theme:resolvedTheme,language,focus:IMPORT_KINDS.includes(kind)?kind:undefined,rankInputs:readJsonStorage('charRankInputs',{})}),[send,preset,kind,resolvedTheme,language]);
    const pasteImages=event=>{
        if(!ready||confirmClose||event.target.closest?.('input,textarea,[contenteditable="true"]'))return;
        const data=event.clipboardData;
        let files=Array.from(data?.files||[]).filter(file=>file.type.startsWith('image/'));
        if(!files.length)files=Array.from(data?.items||[]).filter(item=>item.kind==='file'&&item.type.startsWith('image/')).map(item=>item.getAsFile()).filter(Boolean);
        if(!files.length)return;
        event.preventDefault();send({type:'paste-images',files:files.slice(0,20)});
    };
    const live=useRef({api,context,onClose:requestClose,t,surveyData,onCharacterProgress});live.current={api,context,onClose:requestClose,t,surveyData,onCharacterProgress};
    useEffect(()=>{context();},[context,ready]);
    useEffect(()=>{
        alive.current=true;
        const unload=event=>{if(dirty.current||saving.current){event.preventDefault();event.returnValue='';}};
        window.addEventListener('beforeunload',unload);
        return()=>{alive.current=false;choices.current?.resolve(null);modes.current?.resolve(null);window.removeEventListener('beforeunload',unload);};
    },[]);
    useEffect(()=>{
        let cancelled=false;
        frameReady.current=false;frameModes.current=false;
        const receive=async event=>{
            if(!validFrameMessage(event,frame.current?.contentWindow,token))return;
            const data=event.data;
            const {api,context,onClose,t}=live.current;
            if(data.type==='ready'){frameReady.current=true;frameModes.current=Array.isArray(data.features)&&data.features.includes('mode');setReady(true);context();return;}
            if(data.type==='dirty'){dirty.current=data.dirty===true;return;}
            if(data.type==='close'){onClose();return;}
            if(data.type==='choice'&&choices.current?.id===data.id){choices.current.resolve(data.choices);choices.current=null;return;}
            if(data.type==='mode-choice'&&modes.current?.id===data.id){modes.current.resolve(['merge','overwrite'].includes(data.mode)?data.mode:null);modes.current=null;return;}
            if(data.type!=='save')return;
            if(saving.current){send({type:'saved',id:data.id,error:t('recognition.busy')});return;}
            saving.current=true;
            const current=()=>alive.current&&!cancelled&&activeUser.current===owner.current;
            try{
                const runtime=await loadRecognitionState(),packet=runtime.validateRecognitionTransfer(data.transfer);
                if(!current())throw Error(uiText('계정이 변경되어 저장을 중지했어요. 창을 다시 열어주세요.'));
                if(['character','rankDetail'].includes(packet.kind)){packet.fields=runtime.withoutDerivedRankFields(packet.fields);if(!Object.keys(packet.fields).length)throw Error(uiText('역산할 캐랭 상세 항목이 없어요.'));}
                let adapter=packet.kind==='card'?{...runtime.cardImportAdapter,read:()=>readCalculatorCards(runtime,packet.fields),sources:(local,remote)=>({localFields:runtime.cardFields(local),remoteFields:runtime.cardFields(remote)})}:packet.kind==='area'?runtime.AREA_STORAGE:['character','rankDetail'].includes(packet.kind)?{...runtime.CHARACTER_PROGRESS_STORAGE,read:()=>readCalculatorProgress(runtime,packet.fields,live.current.surveyData),sources:(local,remote)=>({localFields:runtime.characterProgressFields(local),remoteFields:remote?runtime.characterProgressFields(remote):{}})}:runtime.mysekaiImportAdapter(packet.fields,packet.preset);
                if(['character','rankDetail'].includes(packet.kind)){
                    const master=await loadRankMaster();
                    if(!current())throw Error(uiText('계정이 변경되어 저장을 중지했어요.'));
                    adapter=runtime.createRankProgressAdapter(adapter,packet.fields,master,{readInputs:()=>readJsonStorage('charRankInputs',{})});
                }
                const userId=owner.current&&api.isUserStateSyncConfigured()?owner.current:undefined;
                const getState=packet.kind==='card'?(_namespace,id)=>runtime.readCardAccount(api.getUserState,id):api.getUserState;
                if(userId&&api.needsLinkedAccountRestore(adapter.namespace,userId)){
                    const state=await getState(adapter.namespace,userId);
                    if(!current())throw Error(uiText('계정이 변경되어 저장을 중지했어요.'));
                    const raw=state?.data?.__wrapped?state.data.payload:state?.data;
                    const value=state?adapter.parse(raw):undefined;
                    if(state&&!value)throw Error(uiText('계정 저장 형식을 확인하지 못했어요.'));
                    api.restoreLinkedAccountState(adapter.namespace,userId,['furniture','talks'].includes(packet.kind)?runtime.MYSEKAI_IMPORT_STORAGE:adapter,value);
                }
                const outcome=await runtime.saveRecognizedState({adapter,getState,putState:api.putUserState,userId,incoming:packet.fields,isCurrent:current,
                    describe:key=>{
                        const parts=JSON.parse(key),meta=packet.descriptions?.[key];
                        const image=typeof meta?.image==='string'&&/^(https:\/\/asset\.rilaksekai\.com\/(face|usingnui)\/|\/(area-recognition|assets)\/)[\w/.-]+\.(webp|png)$/.test(meta.image)?meta.image:undefined;
                        return {title:String(meta?.title||parts[0]).slice(0,180),card:packet.kind==='card',image,subtitle:['character','rankDetail'].includes(packet.kind)?uiText(runtime.progressFieldLabel(parts[1])):parts[1]==='masterRank'?uiText('마스터랭크'):parts[1]==='skillLevel'?uiText('스킬 레벨'):'',kind:['character','rankDetail'].includes(packet.kind)?parts[1]:packet.kind==='area'?'percent':packet.kind==='talks'?'read':parts[1]};
                    },
                    // 이전 버전 프레임은 선택 화면이 없으므로 기존처럼 병합만 한다.
                    chooseMode:frameModes.current?info=>new Promise(resolve=>{modes.current={id:data.id,resolve};send({type:'mode',id:data.id,kind:packet.kind,removals:info.removals});}):undefined,
                    confirm:items=>new Promise(resolve=>{choices.current={id:data.id,resolve};send({type:'conflicts',id:data.id,items});})});
                if(outcome.cancelled){send({type:'saved',id:data.id,cancelled:true,message:t('recognition.cancelled')});return;}
                if(!current())throw Error(uiText('계정이 변경되어 화면에 반영하지 않았어요.'));
                if(packet.kind==='card')projectRecognizedCards(outcome.value,packet.fields);
                if(packet.kind==='area')projectRecognizedAreas(outcome.value,packet.fields);
                if(['character','rankDetail'].includes(packet.kind)){const fields=adapter.savedFields(outcome.value),entries=projectRecognizedCharacters(outcome.value,fields);live.current.onCharacterProgress?.(outcome.value,fields,entries);markCharacterProgressProjected(outcome.value,fields);}
                if(packet.kind==='furniture'){
                    const response=await fetch(`${process.env.PUBLIC_URL||''}/nui-recognition/manifest.json`,{cache:'no-cache'});
                    if(!response.ok)throw Error(uiText('가구는 저장했지만 누이 보너스를 갱신하지 못했어요. 다시 저장해주세요.'));
                    const manifest=await response.json();if(!current())throw Error(uiText('계정이 변경되어 화면에 반영하지 않았어요.'));
                    projectRecognizedNui(outcome.value,manifest,runtime.nuiBonuses);
                }
                if(current()){
                    window.dispatchEvent(new CustomEvent(RECOGNITION_UPDATED,{detail:{kind:packet.kind,preset:packet.preset}}));
                    send({type:'saved',id:data.id,message:t(outcome.account?'recognition.saved_account':'recognition.saved_local')});
                }
            }catch(e){if(alive.current)send({type:'saved',id:data.id,error:uiText(e.message)||t('recognition.error')});}
            finally{saving.current=false;}
        };
        window.addEventListener('message',receive);
        const timer=window.setTimeout(()=>{if(!frameReady.current)setError(live.current.t('recognition.error'));},20_000);
        return()=>{cancelled=true;choices.current?.resolve(null);choices.current=null;modes.current?.resolve(null);modes.current=null;window.removeEventListener('message',receive);window.clearTimeout(timer);};
    },[token,send]);
    const src=`${process.env.PUBLIC_URL||''}/recognition/recognition-frame.html?retry=${retry}#token=${token}`;
    return createPortal(<><div className="account-import-overlay" onClick={requestClose}>
        <section ref={dialog} role="dialog" aria-modal="true" aria-labelledby="account-import-title" tabIndex={-1} className="account-import-modal" onClick={event=>event.stopPropagation()} onPaste={pasteImages}>
            <header><h2 id="account-import-title">{t('recognition.import')} <span>({String(t('recognition.import_kinds')).replace(/^\(|\)$/g,'').split(' / ').map((label,index)=><React.Fragment key={label}>{index>0&&' / '}{IMPORT_KINDS[index]===kind?<strong className="account-import-kind-focus">{label}</strong>:label}</React.Fragment>)})</span></h2><button type="button" onClick={requestClose} aria-label={t('recognition.close')}>×</button></header>
            {!ready&&<div className="account-import-loading" role="status">{error||t('recognition.loading')}{error&&<button type="button" onClick={()=>{setError('');setReady(false);setRetry(value=>value+1);}}>{t('recognition.retry')}</button>}</div>}
            <iframe ref={frame} src={src} title={t('recognition.import')} allow="clipboard-read; clipboard-write" tabIndex={0} onLoad={context}/>
        </section>
    </div><ConfirmModal isOpen={confirmClose} overlayClassName="account-import-confirm" title={t('recognition.unsaved_title')} message={t('recognition.unsaved')} confirmText={t('recognition.discard')} cancelText={t('recognition.keep_editing')} onCancel={()=>setConfirmClose(false)} onConfirm={onClose}/></>,document.body);
}
