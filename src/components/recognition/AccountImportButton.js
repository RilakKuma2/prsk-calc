import React from 'react';
import { useTranslation } from '../../contexts/LanguageContext';
import './AccountImport.css';

// `kind` names the recognition kind of the screen the button sits on, so the
// import title emphasises it and its tutorial opens first.
export default function AccountImportButton({preset,kind,onOpen,className='',iconOnly=false}){
    const translation=useTranslation();
    const label=translation?.t('recognition.import')||'인겜 계정정보 불러오기';
    return <button type="button" className={`account-import-trigger${iconOnly?' account-import-trigger--icon':''} ${className}`} aria-label={label} title={iconOnly?label:undefined} aria-haspopup="dialog" onClick={()=>{
        onOpen?.();window.dispatchEvent(new CustomEvent('open-account-import',{detail:{preset,kind}}));
    }}><svg viewBox="0 0 24 24" width={iconOnly?14:17} height={iconOnly?14:17} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/></svg>{!iconOnly&&label}</button>;
}
