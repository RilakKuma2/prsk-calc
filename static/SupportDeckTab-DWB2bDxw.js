import{r as e}from"./rolldown-runtime-XKyaHtl9.js";import{A as t,I as n,M as r,c as i,i as a,l as o,t as s}from"./uiText-CXMmpp92.js";import{G as c,m as l,nt as ee,rt as u}from"./index-DxqtDLG4.js";import{t as d}from"./CharacterSelector-DqMNmcLh.js";import{L as te,R as ne,t as re}from"./deckRecommendation-DulFvzrR.js";import ie from"./AccountImportButton-Cs2oXtg0.js";import{_ as ae,d as f,f as p,g as m,h as oe,l as h,m as se,u as g,v as _}from"./deckUtils-BMt7Ohov.js";import{h as v,n as y,t as b}from"./env-oEuwIDn6.js";var x=e(n()),S=u(),C=25,w=5,T=[0,1,2,3,4,5],ce=[1,2,3,4],le=v(b,`api/cards`),ue=[{key:`rarity4`,label:`★4`,typeBonus:25,masterRankBonus:[10,12.5,15,17.5,20,25],canPickup:!0,memberBonus:20,pickupBonus:30},{key:`birthday`,label:`BN/AN`,typeBonus:25,masterRankBonus:[5,7,9,11,13,15],canPickup:!1},{key:`rarity3`,label:`★3`,typeBonus:25,masterRankBonus:[0,1,2,3,4,5],canPickup:!1},{key:`rarity2`,label:`★2`,typeBonus:25,masterRankBonus:[0,.2,.4,.6,.8,1],canPickup:!1},{key:`rarity1`,label:`★1`,typeBonus:25,masterRankBonus:[0,.1,.2,.3,.4,.5],canPickup:!1}],E=ue.reduce((e,t)=>(e[t.key]=t,e),{"":s({key:``,typeBonus:0,masterRankBonus:[0,0,0,0,0,0],canPickup:!1},`비움`)}),D=(e,t)=>t.bonus===e.bonus?Number(t.hasWorldLinkBonus)===Number(e.hasWorldLinkBonus)?t.date===e.date?Number(t.card.id)-Number(e.card.id):t.date-e.date:Number(t.hasWorldLinkBonus)-Number(e.hasWorldLinkBonus):t.bonus-e.bonus,O=()=>Array.from({length:C},()=>({cardId:null,masterRank:0,skillLevel:1})),k=e=>{let t=O();return Array.isArray(e)&&e.slice(0,C).forEach((e,n)=>{t[n]={cardId:e?.cardId??null,masterRank:Number(e?.masterRank)||0,skillLevel:Number(e?.skillLevel)||1}}),t},A=()=>Array.from({length:w},()=>({rarityKey:`rarity4`,masterRank:0,pickup:!1,featured:!0,typeMatched:!0})),de=e=>{let t=A();return Array.isArray(e)&&e.slice(0,w).forEach((e,n)=>{let r=E[e?.rarityKey]?e.rarityKey:``,i=!!r;t[n]={rarityKey:r,masterRank:Math.max(0,Math.min(5,Number(e?.masterRank)||0)),pickup:i&&r===`rarity4`?!!e?.pickup:!1,featured:i?!!e?.featured:!1,typeMatched:i?!!e?.typeMatched:!1}}),t},fe=e=>{let t=E[e?.rarityKey]||E[``];if(!t.key)return{member:0,character:0,type:0,masterRank:0,total:0};let n=Math.max(0,Math.min(5,Number(e.masterRank)||0)),r={member:t.canPickup&&e.pickup?t.pickupBonus:0,character:e.featured?25:0,type:e.typeMatched?t.typeBonus:0,masterRank:t.masterRankBonus[n]||0};return{...r,total:Object.values(r).reduce((e,t)=>e+t,0)}},pe=()=>w*fe({rarityKey:`rarity4`,masterRank:5,pickup:!0,featured:!0,typeMatched:!0}).total,me=(e,t)=>{let n=100+Number(e||0),r=100+Number(t||0);return n<=0||r<=n?0:(r-n)/n*100},j=e=>e===`birthday`?4:e===`rarity3`?3:e===`rarity2`?2:e===`rarity1`?1:e?4:0,he=({rarityKey:e,masterRank:t=0,previewCharId:n=21,card:r=null,skillText:i=`SLV.4`,emptyText:o=a(`비움`)})=>{let s=j(e),c=e===`birthday`,l=s>0&&s<=2,ee=c?`cardFrame_bd.webp`:l?`frame_2star.webp`:`Frame.webp`,u=c?`rairity_birth.webp`:l?`star_normal.webp`:`afterstar.webp`,d=Math.max(0,Math.min(5,Number(t)||0)),te=r?v(y,`face/res0${String(f(r)||1).padStart(2,`0`)}_no${String(r?.card_image_id||`001`).padStart(3,`0`)}_normal.webp`):v(y,`face/res0${String(n).padStart(2,`0`)}_no001_normal.webp`);return(0,S.jsxs)(`div`,{className:`support-card-thumb support-main-preview-card with-levels ${e?``:`empty`}`,children:[(0,S.jsx)(`img`,{className:`support-card-face`,src:te,alt:a(`메인덱 미리보기`),loading:`lazy`,onError:e=>{e.target.src=v(y,`face/res0${String(n).padStart(2,`0`)}_no001_normal.webp`)}}),(0,S.jsx)(`img`,{className:`support-card-frame`,src:`/assets/card_style/${ee}`,alt:``,loading:`lazy`,"aria-hidden":`true`}),(0,S.jsx)(`img`,{className:`support-card-attribute`,src:`/assets/card_style/pure.webp`,alt:`pure`,loading:`lazy`}),e&&c&&(0,S.jsx)(`img`,{className:`support-card-birthday`,src:`/assets/card_style/${u}`,alt:`birthday`,loading:`lazy`}),e&&!c&&(0,S.jsx)(`div`,{className:`support-card-stars`,"aria-label":`${s} star`,children:Array.from({length:s},(e,t)=>(0,S.jsx)(`img`,{src:`/assets/card_style/${u}`,alt:``,loading:`lazy`,"aria-hidden":`true`},t))}),(0,S.jsx)(`div`,{className:`support-skill-badge`,children:e?i:o}),d>0&&(0,S.jsx)(`img`,{className:`support-mastery-badge`,src:`/assets/card_style/masterRank_S_${d}.webp`,alt:`master rank ${d}`,loading:`lazy`})]})},M=({value:e,options:t,onChange:n,prefix:r,suffix:i=``,formatOption:a})=>{let[o,s]=(0,x.useState)(!1),c=(0,x.useRef)(null),l=e=>a?a(e):`${e}${i}`;return(0,x.useEffect)(()=>{if(!o)return;let e=e=>{c.current&&!c.current.contains(e.target)&&s(!1)};return document.addEventListener(`mousedown`,e),()=>document.removeEventListener(`mousedown`,e)},[o]),(0,S.jsxs)(`div`,{className:`support-select`,ref:c,style:{zIndex:o?80:1},children:[(0,S.jsxs)(`button`,{type:`button`,className:`support-select-button ${o?`open`:``}`,onClick:()=>s(e=>!e),children:[(0,S.jsx)(`span`,{children:r}),(0,S.jsx)(`strong`,{children:l(e)})]}),o&&(0,S.jsx)(`div`,{className:`support-select-menu`,children:t.map(t=>(0,S.jsx)(`button`,{type:`button`,className:t===e?`selected`:``,onClick:()=>{n(t),s(!1)},children:l(t)},t))})]})},ge=({value:e,options:t,onChange:n,prefix:r})=>{let[i,a]=(0,x.useState)(!1),o=(0,x.useRef)(null),s=t.find(t=>t.key===e)||t[0];return(0,x.useEffect)(()=>{if(!i)return;let e=e=>{o.current&&!o.current.contains(e.target)&&a(!1)};return document.addEventListener(`mousedown`,e),()=>document.removeEventListener(`mousedown`,e)},[i]),(0,S.jsxs)(`div`,{className:`support-select`,ref:o,style:{zIndex:i?80:1},children:[(0,S.jsxs)(`button`,{type:`button`,className:`support-select-button ${i?`open`:``}`,onClick:()=>a(e=>!e),children:[(0,S.jsx)(`span`,{children:r}),(0,S.jsx)(`strong`,{children:s.label})]}),i&&(0,S.jsx)(`div`,{className:`support-select-menu`,children:t.map(t=>(0,S.jsx)(`button`,{type:`button`,className:t.key===e?`selected`:``,onClick:()=>{n(t.key),a(!1)},children:t.label},t.key||`empty`))})]})},N=()=>{let{language:e,t:n}=ee(),[s,u]=(0,x.useState)(1),[v,y]=(0,x.useState)({}),[b,j]=(0,x.useState)(()=>A()),[N,_e]=(0,x.useState)(!1),[ve,ye]=(0,x.useState)(!1),[P,be]=(0,x.useState)([]),[F,xe]=(0,x.useState)(!0),[I,Se]=(0,x.useState)(``),[L,R]=(0,x.useState)(null),[z,B]=(0,x.useState)(null),[Ce,V]=(0,x.useState)(!1),[we,H]=(0,x.useState)(1),[U,W]=(0,x.useState)(!1),[Te,Ee]=(0,x.useState)(5),[De,Oe]=(0,x.useState)(4),[G,ke]=(0,x.useState)(()=>{let e=Number(r(`calcPreviewCharId`));return Number.isSafeInteger(e)&&e>0?e:21}),Ae=(0,x.useRef)(null);(0,x.useEffect)(()=>{o(`calcPreviewCharId`,String(G))},[G]),(0,x.useEffect)(()=>{let e=t(`supportDeckState`,{},e=>!!e&&typeof e==`object`&&!Array.isArray(e));e.selectedCharId&&u(Number(e.selectedCharId)||1),e.decks&&typeof e.decks==`object`&&!Array.isArray(e.decks)&&y(e.decks),e.mainDeckSlots&&j(de(e.mainDeckSlots)),typeof e.finaleEnabled==`boolean`&&_e(e.finaleEnabled),ye(!0)},[]),(0,x.useEffect)(()=>{ve&&i(`supportDeckState`,{selectedCharId:s,decks:v,mainDeckSlots:b,finaleEnabled:N})},[v,N,ve,b,s]),(0,x.useEffect)(()=>{H(Number(s))},[s]),(0,x.useEffect)(()=>{if(!U)return;let e=e=>{Ae.current&&!Ae.current.contains(e.target)&&W(!1)};return document.addEventListener(`click`,e),()=>document.removeEventListener(`click`,e)},[U]),(0,x.useEffect)(()=>{let e=!0;return(async()=>{xe(!0),Se(``);try{let t=await fetch(le,{cache:`reload`});if(!t.ok)throw Error(`HTTP ${t.status}`);let n=await t.json();e&&be(Array.isArray(n)?n:[])}catch(t){console.error(`Failed to load support cards`,t),e&&Se(a(`카드 목록을 불러오지 못했습니다.`))}finally{e&&xe(!1)}})(),()=>{e=!1}},[]);let je=(0,x.useMemo)(()=>k(v[s]),[v,s]),K=(0,x.useMemo)(()=>P.reduce((e,t)=>(e.set(Number(t.id),t),e),new Map),[P]),q=(0,x.useMemo)(()=>oe(s),[s]),{fourStarCount:Me,hasWl3:Ne}=(0,x.useMemo)(()=>{let e=0,t=!1;return P.forEach(n=>{f(n)===Number(s)&&Number(n.rarity)===4&&n.type!==`Birthday`&&n.type!==`Anniversary`&&(m(n)===3?t=!0:e++)}),{fourStarCount:e,hasWl3:t}},[P,s]),J=(0,x.useMemo)(()=>je.map(e=>{let t=e.cardId?K.get(Number(e.cardId)):null;return{slot:e,card:t,bonus:h(t,e.masterRank,e.skillLevel,s)}}),[K,je,s]),Pe=(0,x.useMemo)(()=>J.reduce((e,t)=>e+t.bonus.total,0),[J]),Fe=(0,x.useMemo)(()=>b.map(e=>({slot:e,rarityOption:E[e.rarityKey]||E[``],bonus:fe(e)})),[b]),Y=(0,x.useMemo)(()=>Fe.reduce((e,t)=>e+t.bonus.total,0),[Fe]),Ie=Pe+(N?50:0),Le=Ie/2,X=Y+Ie,Re=Y+Le,ze=Y>0,Z=(0,x.useMemo)(()=>pe(),[])+(0,x.useMemo)(()=>P.filter(e=>q.includes(f(e))&&m(e)!==3).map(e=>({card:e,bonus:h(e,5,4,s).total,hasWorldLinkBonus:ae(e,s),date:_(e.available_from)?.getTime()||0})).sort(D).slice(0,C).reduce((e,t)=>e+t.bonus,0)+(N?50:0),[P,N,s,q]),Be=me(X,Z),Ve=Math.abs(Z-X)<=1e-4,He=!F&&!I&&Z>0&&(Ve||Z>X+1e-4&&Be>0),Ue=(0,x.useMemo)(()=>J.filter(e=>e.card).length,[J]),We=e=>n(`support.slot_label`,{n:e+1}),Ge=e=>n(`support.slot`,{n:e+1}),Q=(e,t)=>{y(n=>{let r=k(n[s]),i=r[e];return r[e]=typeof t==`function`?t(i):{...i,...t},{...n,[s]:r}})},$=(e,t)=>{j(n=>{let r=de(n),i=r[e],a={...i,...t};if(Object.prototype.hasOwnProperty.call(t,`rarityKey`)){let e=!!t.rarityKey;a.masterRank=e?i.masterRank:0,a.featured=e,a.typeMatched=e,a.pickup=e&&t.rarityKey===`rarity4`?i.pickup:!1}return a.rarityKey!==`rarity4`&&(a.pickup=!1),r[e]=a,r})},Ke=()=>{j(A())},qe=()=>{j(Array.from({length:w},()=>({rarityKey:`rarity4`,masterRank:5,pickup:!0,featured:!0,typeMatched:!0})))},Je=e=>{L!==null&&(Q(L,{cardId:e.id}),R(null))},Ye=e=>{H(Number(s)),R(e)},Xe=()=>{L!==null&&(Q(L,{cardId:null}),R(null))},Ze=()=>{window.confirm(n(`support.clear_confirm`).replace(`{{name}}`,p(s,e)))&&y(e=>({...e,[s]:O()}))},Qe=()=>{let e=P.filter(e=>q.includes(f(e))&&m(e)!==3).map(e=>({card:e,bonus:h(e,5,4,s).total,hasWorldLinkBonus:ae(e,s),date:_(e.available_from)?.getTime()||0})).sort(D),t=O();e.slice(0,C).forEach(({card:e},n)=>{t[n]={cardId:e.id,masterRank:5,skillLevel:4}}),y(e=>({...e,[s]:t}))},$e=()=>{let r=(e,t)=>window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:e,type:t,duration:2400}})),i=t(l,{});if(!re(i)){r(n(`support.recommend_import_required`),`error`);return}let a=new Set(i.ownedCardIds.map(String)),o=P.filter(e=>a.has(String(e.id))&&q.includes(f(e))&&m(e)!==3).map(e=>{let n=String(e.id),r={...i.cardDetails?.[n],...t(`ebc_card_stats_${n}`,{})},a=Math.min(5,Math.max(0,Math.trunc(Number(r.masterRank))||0)),o=Math.min(4,Math.max(1,Math.trunc(Number(r.skillLevel))||1));return{card:e,masterRank:a,skillLevel:o,bonus:h(e,a,o,s).total,hasWorldLinkBonus:ae(e,s),date:_(e.available_from)?.getTime()||0}}).filter(e=>e.bonus>0).sort(D).slice(0,C);if(!o.length){r(n(`support.support_owned_empty`).replace(`{{name}}`,p(s,e)),`error`);return}let c=O();o.forEach(({card:e,masterRank:t,skillLevel:n},r)=>{c[r]={cardId:e.id,masterRank:t,skillLevel:n}}),y(e=>({...e,[s]:c})),r(n(`support.support_owned_applied`).replace(`{{count}}`,o.length))},et=()=>{y(e=>{let t=k(e[s]).sort((e,t)=>{let n=e.cardId?K.get(Number(e.cardId)):null,r=t.cardId?K.get(Number(t.cardId)):null,i=h(n,e.masterRank,e.skillLevel,s).total,a=h(r,t.masterRank,t.skillLevel,s).total;return a===i?n&&!r?-1:!n&&r?1:Number(t.cardId||0)-Number(e.cardId||0):a-i});return{...e,[s]:t}})},tt=()=>{y(e=>{let t=k(e[s]).map(e=>e.cardId?{...e,masterRank:Te,skillLevel:De}:e);return{...e,[s]:t}}),W(!1),je.some(e=>!e.cardId)&&window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:n(`support.bulk_cards_only`),duration:2400}}))},nt=L===null?null:J[L];return(0,S.jsxs)(`div`,{id:`support-tab-content`,className:`support-tab`,children:[(0,S.jsx)(`style`,{children:`
                .support-tab {
                    --support-border: #dbe4ef;
                    --support-ink: #263445;
                    --support-muted: #64748b;
                    --support-blue: #2563eb;
                    --support-cyan: #0f9fbd;
                    --support-green: #0f9f6e;
                    --support-rose: #d94676;
                    color: var(--support-ink);
                    text-align: left;
                }

                .support-header {
                    display: grid;
                    grid-template-columns: minmax(220px, 1fr) auto;
                    gap: 14px;
                    align-items: end;
                    margin-bottom: 14px;
                }

                .support-title-row {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    flex-wrap: wrap;
                }

                .support-title-row h2 {
                    margin: 0;
                    font-size: 22px;
                    line-height: 1.2;
                    color: var(--support-ink);
                }

                .support-summary {
                    display: grid;
                    grid-template-columns: repeat(3, minmax(110px, 1fr));
                    gap: 8px;
                    min-width: 360px;
                }

                .support-summary-box {
                    border: 1px solid var(--support-border);
                    border-radius: 8px;
                    padding: 10px 12px;
                    background: #ffffff;
                    box-shadow: 0 1px 4px rgba(15, 23, 42, 0.05);
                }

                .support-summary-box span {
                    display: block;
                    font-size: 11px;
                    font-weight: 700;
                    color: var(--support-muted);
                    margin-bottom: 3px;
                }

                .support-summary-box strong {
                    display: block;
                    font-size: 20px;
                    line-height: 1.1;
                    color: var(--support-ink);
                    font-variant-numeric: tabular-nums;
                }

                .support-summary-detail {
                    display: flex;
                    align-items: center;
                    gap: 3px;
                    margin-top: 4px;
                    color: #111827;
                    font-size: 10px;
                    font-weight: 800;
                    line-height: 1.1;
                    font-variant-numeric: tabular-nums;
                    white-space: nowrap;
                    letter-spacing: -0.3px;
                }

                .support-summary-box .support-summary-detail span {
                    display: inline;
                    margin-bottom: 0;
                    color: inherit;
                    font-size: 10px;
                    font-weight: inherit;
                }

                .support-summary-box .support-summary-detail .support-summary-total {
                    color: var(--support-blue);
                }

                .support-theory-loss {
                    display: block;
                    margin-top: 5px;
                    color: #94a3b8;
                    font-size: 9px;
                    font-weight: 800;
                    line-height: 1.18;
                    font-variant-numeric: tabular-nums;
                }

                .support-theory-loss b {
                    font-weight: 900;
                }

                .support-theory-loss .support-theory-bonus {
                    color: var(--support-green);
                }

                .support-theory-loss .support-theory-loss-value {
                    color: #dc2626;
                }

                .support-theory-loss .support-theory-perfect {
                    color: var(--support-blue);
                }

                .support-summary-box .support-theory-loss .support-theory-loss-line {
                    display: inline-flex;
                    align-items: baseline;
                    gap: 3px;
                    font-size: inherit;
                    white-space: nowrap;
                }

                .support-summary-box .support-theory-loss b {
                    font-size: inherit;
                }

                .support-summary-box .support-theory-loss .support-theory-loss-line span {
                    display: inline;
                    margin-bottom: 0;
                    color: inherit;
                    font-size: inherit;
                    font-weight: inherit;
                }

                .support-theory-loss-break {
                    display: block;
                }

                .support-toolbar {
                    display: flex;
                    align-items: center;
                    justify-content: flex-start;
                    gap: 8px;
                    margin: 8px 0 12px;
                    flex-wrap: wrap;
                }

                .support-action-group {
                    display: flex;
                    align-items: center;
                    justify-content: flex-end;
                    gap: 8px;
                    flex-wrap: wrap;
                }

                .support-chip {
                    display: inline-flex;
                    align-items: center;
                    margin-right: auto;
                    height: 30px;
                    padding: 0 10px;
                    border-radius: 8px;
                    border: 1px solid #cde7ef;
                    background: #f0fbff;
                    color: #0e7490;
                    font-size: 12px;
                    font-weight: 800;
                    white-space: nowrap;
                }

                .support-bulk-wrap {
                    position: relative;
                }

                .support-toolbar-break {
                    display: none;
                }

                .support-bulk-panel {
                    position: absolute;
                    top: calc(100% + 6px);
                    right: 0;
                    z-index: 100;
                    background: #ffffff;
                    border: 1px solid #bfdbfe;
                    border-radius: 10px;
                    box-shadow: 0 8px 24px rgba(15, 23, 42, 0.16);
                    padding: 12px 14px;
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    white-space: nowrap;
                    font-size: 12px;
                    font-weight: 800;
                    color: var(--support-ink);
                }

                .support-bulk-panel label {
                    color: var(--support-muted);
                    font-size: 11px;
                }

                .support-bulk-apply {
                    height: 30px;
                    padding: 0 12px;
                    border-radius: 8px;
                    border: 0;
                    background: var(--support-blue);
                    color: #ffffff;
                    font-size: 12px;
                    font-weight: 900;
                    cursor: pointer;
                    transition: background 0.15s ease;
                }

                .support-bulk-apply:hover {
                    background: #1d4ed8;
                }

                .support-ghost-button {
                    height: 32px;
                    border: 1px solid #cbd5e1;
                    border-radius: 8px;
                    background: #ffffff;
                    color: #475569;
                    font-weight: 800;
                    font-size: 12px;
                    padding: 0 12px;
                    cursor: pointer;
                    transition: border-color 0.16s ease, color 0.16s ease, background 0.16s ease;
                }

                .support-ghost-button:hover {
                    border-color: #94a3b8;
                    color: #1e293b;
                    background: #f8fafc;
                }

                .support-ghost-button:disabled {
                    cursor: default;
                    opacity: 0.55;
                }

                .support-owned-group {
                    display: flex;
                    align-items: center;
                    gap: 8px;
                }

                .support-ghost-button.support-owned-button,
                .support-ghost-button.support-owned-button:hover {
                    border-color: #111111;
                    background: #111111;
                    color: #ffffff;
                }

                .support-ghost-button.support-owned-button:hover:not(:disabled) {
                    background: #000000;
                }

                .support-tab .account-import-trigger.support-import-button {
                    height: 32px;
                    padding: 0 12px;
                    border-radius: 8px;
                    font-size: 12px;
                    font-weight: 800;
                    gap: 5px;
                }

                .support-ghost-button.active {
                    border-color: #22c55e;
                    background: #ecfdf5;
                    color: #047857;
                }

                .support-main-open-button,
                .support-main-open-button.active {
                    border-color: #0f766e;
                    background: #0f766e;
                    color: #ffffff;
                    box-shadow: 0 5px 14px rgba(15, 118, 110, 0.24);
                }

                .support-main-open-button:hover,
                .support-main-open-button.active:hover {
                    border-color: #115e59;
                    background: #115e59;
                    color: #ffffff;
                }

                .support-grid {
                    display: grid;
                    grid-template-columns: repeat(5, minmax(0, 1fr));
                    gap: 10px;
                }

                .support-slot {
                    min-width: 0;
                    border: 1px solid var(--support-border);
                    border-radius: 8px;
                    background: #ffffff;
                    padding: 8px;
                    box-shadow: 0 2px 8px rgba(15, 23, 42, 0.06);
                }

                .support-slot-card {
                    display: block;
                    width: 100%;
                    aspect-ratio: 1 / 1;
                    border: 0;
                    padding: 0;
                    margin: 0;
                    border-radius: 8px;
                    background: #f8fafc;
                    cursor: pointer;
                    position: relative;
                    overflow: visible;
                }

                .support-empty-card {
                    width: 100%;
                    height: 100%;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    gap: 6px;
                    border: 1px dashed #b8c5d6;
                    border-radius: 8px;
                    color: #64748b;
                    background: #f8fafc;
                    font-size: 12px;
                    font-weight: 800;
                }

                .support-empty-card span:first-child {
                    font-size: 24px;
                    line-height: 1;
                    color: #94a3b8;
                }

                .support-slot-meta {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 6px;
                    margin-top: 7px;
                    min-height: 18px;
                    font-size: 11px;
                    font-weight: 800;
                    color: var(--support-muted);
                }

                .support-slot-meta strong {
                    color: var(--support-green);
                    font-variant-numeric: tabular-nums;
                }

                .support-slot-controls {
                    display: grid;
                    grid-template-columns: 1fr 1fr;
                    gap: 5px;
                    margin-top: 7px;
                }

                .support-select {
                    position: relative;
                    min-width: 0;
                }

                .support-select-button {
                    width: 100%;
                    height: 32px;
                    border: 1px solid #d5deea;
                    border-radius: 8px;
                    background: #ffffff;
                    color: #334155;
                    padding: 0 7px;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 4px;
                    cursor: pointer;
                    font-size: 11px;
                    font-weight: 800;
                    white-space: nowrap;
                }

                .support-select-button.open,
                .support-select-button:hover {
                    border-color: #93c5fd;
                    color: var(--support-blue);
                }

                .support-select-button span {
                    color: #64748b;
                    font-weight: 700;
                }

                .support-select-menu {
                    position: absolute;
                    z-index: 200;
                    left: 0;
                    min-width: 100%;
                    width: max-content;
                    top: calc(100% + 4px);
                    border: 1px solid #bfdbfe;
                    border-radius: 8px;
                    background: #ffffff;
                    box-shadow: 0 8px 24px rgba(15, 23, 42, 0.18);
                    padding: 4px;
                }

                .support-select-menu button {
                    display: block;
                    width: 100%;
                    height: 28px;
                    border: 0;
                    border-radius: 6px;
                    background: transparent;
                    color: #334155;
                    font-size: 12px;
                    font-weight: 800;
                    cursor: pointer;
                }

                .support-select-menu button:hover,
                .support-select-menu button.selected {
                    background: #eff6ff;
                    color: var(--support-blue);
                }

                .support-card-thumb {
                    position: relative;
                    width: 100%;
                    height: 100%;
                    border-radius: 8px;
                    overflow: hidden;
                    background: #e2e8f0;
                    box-shadow: inset 0 0 0 1px rgba(15, 23, 42, 0.08);
                }

                .support-card-thumb.selected {
                    box-shadow: 0 0 0 3px #22c55e, inset 0 0 0 1px rgba(15, 23, 42, 0.08);
                }

                .support-card-face,
                .support-card-frame {
                    position: absolute;
                    inset: 0;
                    width: 100%;
                    height: 100%;
                    object-fit: cover;
                }

                .support-card-thumb.picker .support-card-face {
                    object-fit: contain;
                    background: #edf2f7;
                }

                .support-card-frame {
                    z-index: 2;
                    pointer-events: none;
                }

                .support-card-attribute {
                    position: absolute;
                    top: 2%;
                    left: 2%;
                    z-index: 3;
                    width: 22%;
                    height: 22%;
                    object-fit: contain;
                    pointer-events: none;
                }

                .support-card-stars {
                    position: absolute;
                    z-index: 3;
                    bottom: 4%;
                    left: 3%;
                    width: 94%;
                    display: flex;
                    gap: 1%;
                    pointer-events: none;
                }

                .support-card-thumb.with-levels .support-card-stars {
                    bottom: 18%;
                    left: 5%;
                    width: 74%;
                }

                .support-card-thumb.with-levels .support-card-stars.thumbnail-with-levels {
                    bottom: 8%;
                    left: 6%;
                    width: 90%;
                }

                .support-card-stars.thumbnail-with-levels img {
                    width: 14%;
                }

                .support-card-birthday {
                    position: absolute;
                    z-index: 3;
                    bottom: 3%;
                    left: 4%;
                    width: 22%;
                    height: auto;
                    pointer-events: none;
                }

                .support-card-thumb.with-levels .support-card-birthday {
                    bottom: 18%;
                }

                .support-card-thumb.with-levels .support-card-birthday.thumbnail-with-levels {
                    bottom: 8%;
                    left: 7%;
                    width : 20%;
                }

                .support-wl-badge {
                    position: absolute;
                    z-index: 5;
                    top: 4px;
                    right: 4px;
                    max-width: calc(100% - 8px);
                    padding: 2px 5px;
                    border-radius: 5px;
                    background: rgba(14, 165, 164, 0.92);
                    color: #ffffff;
                    font-size: 10px;
                    font-weight: 900;
                    line-height: 1.2;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    text-shadow: 0 1px 2px rgba(0, 0, 0, 0.35);
                    pointer-events: none;
                }

                .support-skill-badge {
                    position: absolute;
                    z-index: 1;
                    left: 0;
                    bottom: 0;
                    height: 19%;
                    width: 100%;
                    display: flex;
                    align-items: center;
                    justify-content: flex-start;
                    padding: 0 32% 0 7%;
                    border-radius: 0 0 7px 7px;
                    background: rgba(45, 48, 84, 0.9);
                    color: #ffffff;
                    font-size: 15px;
                    font-weight: 900;
                    line-height: 1;
                    letter-spacing: 0;
                    text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
                    pointer-events: none;
                    transform: translateY(-4%);
                }

                .support-mastery-badge {
                    position: absolute;
                    z-index: 6;
                    right: 4%;
                    bottom: 3%;
                    width: 30%;
                    height: auto;
                    object-fit: contain;
                    filter: drop-shadow(0 2px 4px rgba(15, 23, 42, 0.28));
                    pointer-events: none;
                }

                .support-modal.support-main-modal {
                    width: min(1120px, 100%);
                }

                .support-main-summary {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 10px;
                    padding: 12px 14px;
                    border-bottom: 1px solid #e8eef6;
                    background: #ffffff;
                    color: #334155;
                    font-size: 12px;
                    font-weight: 900;
                }

                .support-main-summary strong {
                    color: var(--support-green);
                    font-size: 18px;
                    font-variant-numeric: tabular-nums;
                }

                .support-main-deck-grid {
                    display: grid;
                    grid-template-columns: repeat(5, minmax(0, 1fr));
                    gap: 12px;
                }

                .support-main-slot {
                    min-width: 0;
                    border: 1px solid var(--support-border);
                    border-radius: 8px;
                    background: #ffffff;
                    padding: 10px;
                    box-shadow: 0 2px 8px rgba(15, 23, 42, 0.06);
                }

                .support-main-preview-wrap {
                    width: 100%;
                    aspect-ratio: 1 / 1;
                    margin-bottom: 8px;
                }

                .support-main-preview-card.empty .support-card-face {
                    filter: grayscale(0.35);
                    opacity: 0.54;
                }

                .support-main-preview-card.empty .support-card-attribute,
                .support-main-preview-card.empty .support-card-frame {
                    opacity: 0.62;
                }

                .support-main-slot-header {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 8px;
                    margin-bottom: 8px;
                    font-size: 12px;
                    font-weight: 900;
                    color: var(--support-muted);
                }

                .support-main-slot-header strong {
                    color: var(--support-green);
                    font-variant-numeric: tabular-nums;
                }

                .support-main-toggle {
                    border: 1px solid #d5deea;
                    border-radius: 8px;
                    background: #ffffff;
                    color: #475569;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    font-size: 11px;
                    font-weight: 900;
                    white-space: nowrap;
                    transition: border-color 0.16s ease, color 0.16s ease, background 0.16s ease;
                }

                .support-main-toggle:hover {
                    border-color: #93c5fd;
                    color: var(--support-blue);
                    background: #f8fafc;
                }

                .support-main-toggle.active {
                    border-color: #22c55e;
                    background: #ecfdf5;
                    color: #047857;
                }



                .support-main-toggle:disabled {
                    cursor: not-allowed;
                    opacity: 0.48;
                    background: #f8fafc;
                    color: #94a3b8;
                }

                .support-main-control-grid {
                    display: grid;
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                    gap: 6px;
                }

                .support-main-toggle-row {
                    display: grid;
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    gap: 5px;
                    margin-top: 6px;
                }

                .support-main-toggle {
                    height: 32px;
                    padding: 0 6px;
                }

                .support-main-breakdown {
                    display: grid;
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                    gap: 4px;
                    margin-top: 8px;
                    color: #64748b;
                    font-size: 10px;
                    font-weight: 800;
                }

                .support-main-breakdown span {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 4px;
                    min-width: 0;
                    border-radius: 6px;
                    background: #f8fafc;
                    padding: 4px 5px;
                }

                .support-main-breakdown b {
                    color: #334155;
                    font-variant-numeric: tabular-nums;
                }

                .support-modal-backdrop {
                    position: fixed;
                    inset: 0;
                    z-index: 1000;
                    background: rgba(15, 23, 42, 0.58);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    padding: 24px;
                }

                .support-modal {
                    width: min(1040px, 100%);
                    max-height: 100%;
                    border-radius: 8px;
                    background: #ffffff;
                    box-shadow: 0 26px 70px rgba(15, 23, 42, 0.34);
                    display: flex;
                    flex-direction: column;
                    overflow: visible;
                }

                .support-modal-header {
                    display: grid;
                    grid-template-columns: minmax(0, 1fr) auto;
                    align-items: start;
                    gap: 12px;
                    padding: 14px;
                    border-bottom: 1px solid var(--support-border);
                    background: #f8fbff;
                }

                .support-modal-header h3 {
                    margin: 0 0 4px;
                    font-size: 18px;
                    color: var(--support-ink);
                }

                .support-modal-header p {
                    margin: 0;
                    font-size: 12px;
                    color: var(--support-muted);
                    line-height: 1.4;
                }

                .support-modal-actions {
                    display: flex;
                    gap: 6px;
                    align-items: center;
                }

                .support-modal-close,
                .support-modal-clear {
                    height: 32px;
                    border-radius: 8px;
                    border: 1px solid #cbd5e1;
                    background: #ffffff;
                    color: #334155;
                    font-size: 12px;
                    font-weight: 900;
                    padding: 0 10px;
                    cursor: pointer;
                }

                .support-modal-clear {
                    color: var(--support-rose);
                    border-color: #f5bfd0;
                }

                .support-modal-tools {
                    display: flex;
                    align-items: center;
                    justify-content: flex-end;
                    padding: 12px 14px;
                    border-bottom: 1px solid #e8eef6;
                }

                .support-count {
                    color: var(--support-muted);
                    font-size: 12px;
                    font-weight: 800;
                    white-space: nowrap;
                }

                .support-modal-scroll {
                    overflow-y: auto;
                    padding: 14px;
                }

                .support-picker-section + .support-picker-section {
                    margin-top: 18px;
                }

                .support-picker-heading {
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    margin: 0 0 8px;
                    color: #334155;
                    font-size: 13px;
                    font-weight: 900;
                }

                .support-picker-heading span {
                    color: var(--support-muted);
                    font-size: 11px;
                    font-weight: 800;
                }

                .support-card-picker-button {
                    border: 0;
                    padding: 0;
                    background: transparent;
                    cursor: pointer;
                    text-align: left;
                    min-width: 0;
                    aspect-ratio: 1 / 1;
                }

                .support-empty-list {
                    padding: 40px 12px;
                    text-align: center;
                    color: #64748b;
                    font-size: 14px;
                    font-weight: 800;
                }

                @media (max-width: 920px) {
                    .support-header {
                        grid-template-columns: 1fr;
                    }

                    .support-summary {
                        min-width: 0;
                    }
                }

                @media (max-width: 768px) {
                    .support-tab {
                        padding: 0 2px;
                    }

                    .support-title-row h2 {
                        font-size: 19px;
                    }

                    .support-summary {
                        grid-template-columns: repeat(3, minmax(0, 1fr));
                    }

                    .support-summary-box {
                        padding: 8px 7px;
                    }

                    .support-summary-box span {
                        font-size: 10px;
                    }

                    .support-summary-box strong {
                        font-size: 16px;
                    }

                    .support-toolbar {
                        justify-content: space-between;
                    }

                    /* Mobile rows: [4★ chip · import] / [main deck · finale · owned] /
                       [theory · sort · reset · bulk]. The groups dissolve into the toolbar
                       so their buttons can be reordered; break items end each row. */
                    .support-toolbar {
                        row-gap: 0;
                    }

                    .support-owned-group,
                    .support-action-group {
                        display: contents;
                    }

                    .support-toolbar-break {
                        display: block;
                        flex: 0 0 100%;
                        height: 8px;
                    }

                    .support-chip {
                        margin-right: 0;
                    }

                    /* The chip shrinks and wraps so it keeps the import button beside it. */
                    .support-toolbar .support-chip {
                        order: 1;
                        flex: 0 1 auto;
                        min-width: 0;
                        height: auto;
                        min-height: 30px;
                        margin-right: auto;
                        padding: 4px 10px;
                        line-height: 1.25;
                        white-space: normal;
                        word-break: keep-all;
                    }

                    .support-tab .account-import-trigger.support-import-button {
                        flex: none;
                    }
                    .support-import-button { order: 2; }
                    .support-toolbar-break--1 { order: 3; }
                    .support-main-open-button { order: 4; margin-left: auto; }
                    .support-finale-button { order: 5; }
                    .support-owned-button { order: 6; }
                    .support-toolbar-break--2 { order: 7; }
                    .support-theory-button { order: 8; margin-left: auto; }
                    .support-sort-button { order: 9; }
                    .support-reset-button { order: 10; }
                    .support-bulk-wrap { order: 11; }


                    .support-grid {
                        grid-template-columns: repeat(3, minmax(0, 1fr));
                        gap: 8px;
                    }

                    .support-slot {
                        padding: 6px;
                    }

                    .support-slot-controls {
                        gap: 4px;
                    }

                    .support-select-button {
                        height: 30px;
                        padding: 0 5px;
                        font-size: 10px !important;
                    }

                    .support-select-menu button {
                        font-size: 12px !important;
                    }

                    .support-modal-backdrop {
                        padding: 8px;
                    }

                    .support-modal-header {
                        display: flex;
                        align-items: center;
                        justify-content: space-between;
                        padding: 10px 12px;
                        border-bottom: none;
                    }

                    .support-modal-header h3 {
                        display: none;
                    }

                    .support-modal-actions {
                        justify-content: flex-end;
                        flex-shrink: 0;
                        flex-wrap: nowrap;
                    }

                    .support-modal-header p {
                        display: none;
                    }

                    .support-picker-character-bar {
                        padding: 10px 12px;
                        border-bottom: none;
                    }

                    .support-modal-tools {
                        padding: 8px 12px;
                    }

                    .support-picker-character-button {
                        width: 40px;
                        height: 40px;
                    }



                    .support-main-deck-grid {
                        grid-template-columns: repeat(3, minmax(0, 1fr));
                        gap: 8px;
                    }

                    .support-main-slot {
                        padding: 6px;
                    }

                    .support-main-slot-header {
                        font-size: 10px;
                        margin-bottom: 6px;
                    }

                    .support-main-toggle {
                        height: 26px;
                        padding: 0 3px;
                        font-size: 9px !important;
                    }

                    .support-main-control-grid {
                        gap: 4px;
                    }

                    .support-main-breakdown {
                        font-size: 8px;
                        gap: 2px;
                        margin-top: 6px;
                    }
                }

                @media (max-width: 420px) {
                    .support-grid {
                        grid-template-columns: repeat(3, minmax(0, 1fr));
                        gap: 4px;
                    }

                    .support-slot {
                        padding: 4px;
                    }

                    .support-slot-controls {
                        gap: 3px;
                    }

                    .support-select-button {
                        padding: 0 3px;
                        font-size: 9px !important;
                    }

                    .support-main-deck-grid {
                        grid-template-columns: repeat(3, minmax(0, 1fr));
                        gap: 4px;
                    }

                    .support-main-slot {
                        padding: 4px;
                    }

                    .support-main-slot-header {
                        font-size: 9px;
                        margin-bottom: 4px;
                    }

                    .support-main-toggle {
                        height: 24px;
                        padding: 0 2px;
                        font-size: 8px !important;
                    }

                    .support-main-control-grid {
                        gap: 3px;
                    }

                    .support-main-breakdown {
                        font-size: 7.5px;
                        gap: 1.5px;
                        margin-top: 4px;
                    }
                }
            `}),(0,S.jsxs)(`div`,{className:`support-header`,children:[(0,S.jsxs)(`div`,{className:`support-title-row`,children:[(0,S.jsx)(d,{selectedId:s,onSelect:e=>u(Number(e)),language:e}),(0,S.jsx)(`span`,{className:`support-chip`,children:n(`support.slots_25`)})]}),(0,S.jsxs)(`div`,{className:`support-summary`,children:[(0,S.jsxs)(`div`,{className:`support-summary-box`,children:[(0,S.jsx)(`span`,{children:n(`support.selected`)}),(0,S.jsxs)(`strong`,{children:[Ue,`/`,C]})]}),(0,S.jsxs)(`div`,{className:`support-summary-box`,children:[(0,S.jsx)(`span`,{children:n(`support.event`)}),(0,S.jsx)(`strong`,{children:g(Ie)}),ze&&(0,S.jsxs)(`small`,{className:`support-summary-detail`,style:{whiteSpace:`nowrap`},children:[(0,S.jsxs)(`span`,{children:[`+`,g(Y),` =`]}),(0,S.jsx)(`span`,{className:`support-summary-total`,children:g(X)})]}),He&&(0,S.jsxs)(`small`,{className:`support-theory-loss`,children:[(0,S.jsxs)(`span`,{className:`support-theory-loss-line`,children:[(0,S.jsx)(`span`,{children:n(`support.theory_compare_prefix`)}),(0,S.jsx)(`b`,{className:`support-theory-bonus`,children:g(Z)}),(0,S.jsx)(`span`,{children:n(`support.theory_compare_middle`)})]}),(0,S.jsx)(`br`,{className:`support-theory-loss-break`}),(0,S.jsx)(`span`,{className:`support-theory-loss-line`,children:Ve?(0,S.jsx)(`b`,{className:`support-theory-perfect`,children:n(`support.theory_perfect`)}):(0,S.jsxs)(S.Fragment,{children:[(0,S.jsx)(`b`,{className:`support-theory-loss-value`,children:g(Be)}),(0,S.jsx)(`span`,{children:n(`support.theory_compare_suffix`)})]})})]})]}),(0,S.jsxs)(`div`,{className:`support-summary-box`,children:[(0,S.jsx)(`span`,{children:n(`support.badge`)}),(0,S.jsx)(`strong`,{children:g(Le)}),ze&&(0,S.jsxs)(`small`,{className:`support-summary-detail`,style:{whiteSpace:`nowrap`},children:[(0,S.jsxs)(`span`,{children:[`+`,g(Y),` =`]}),(0,S.jsx)(`span`,{className:`support-summary-total`,children:g(Re)})]})]})]})]}),(0,S.jsxs)(`div`,{className:`support-toolbar`,children:[(0,S.jsx)(`span`,{className:`support-chip`,children:Ne?n(`support.four_star_cards_wl3`).replace(`{{name}}`,p(s,e)).replace(`{{count}}`,Me):n(`support.four_star_cards`).replace(`{{name}}`,p(s,e)).replace(`{{count}}`,Me)}),(0,S.jsx)(`button`,{type:`button`,className:`support-ghost-button support-main-open-button ${ze?`active`:``}`,onClick:()=>V(!0),children:n(`support.main_deck`)}),(0,S.jsxs)(`div`,{className:`support-owned-group`,children:[(0,S.jsx)(`button`,{type:`button`,className:`support-ghost-button support-owned-button`,onClick:$e,disabled:F||!!I,children:n(`support.support_owned`)}),(0,S.jsx)(ie,{kind:`card`,className:`ebc-optimal-import support-import-button`})]}),(0,S.jsx)(`span`,{className:`support-toolbar-break support-toolbar-break--1`,"aria-hidden":`true`}),(0,S.jsx)(`span`,{className:`support-toolbar-break support-toolbar-break--2`,"aria-hidden":`true`}),(0,S.jsxs)(`div`,{className:`support-action-group`,children:[(0,S.jsx)(`button`,{type:`button`,className:`support-ghost-button support-finale-button ${N?`active`:``}`,onClick:()=>_e(e=>!e),"aria-pressed":N,children:n(`support.finale`)}),(0,S.jsx)(`button`,{type:`button`,className:`support-ghost-button support-theory-button`,onClick:Qe,children:n(`support.support_theory`)}),(0,S.jsx)(`button`,{type:`button`,className:`support-ghost-button support-sort-button`,onClick:et,children:n(`support.sort`)}),(0,S.jsx)(`button`,{type:`button`,className:`support-ghost-button support-reset-button`,onClick:Ze,children:n(`support.reset`)}),(0,S.jsxs)(`div`,{className:`support-bulk-wrap`,ref:Ae,children:[(0,S.jsx)(`button`,{type:`button`,className:`support-ghost-button ${U?`active`:``}`,onClick:()=>W(e=>!e),children:n(`support.bulk`)}),U&&(0,S.jsxs)(`div`,{className:`support-bulk-panel`,children:[(0,S.jsx)(`label`,{children:n(`support.master_rank`)}),(0,S.jsx)(c,{value:Te,onChange:e=>Ee(Number(e)),ariaLabel:n(`support.master_rank`),buttonClassName:`!h-[30px] !w-14 !rounded-[7px] !border-[#d5deea] !px-5 !text-xs !font-extrabold`,options:T.map(e=>({value:e,label:e}))}),(0,S.jsx)(`label`,{children:n(`support.skill`)}),(0,S.jsx)(c,{value:De,onChange:e=>Oe(Number(e)),ariaLabel:n(`support.skill`),buttonClassName:`!h-[30px] !w-[72px] !rounded-[7px] !border-[#d5deea] !px-5 !text-xs !font-extrabold`,options:ce.map(e=>({value:e,label:n(`support.skill_level`,{v:e})}))}),(0,S.jsx)(`button`,{type:`button`,className:`support-bulk-apply`,onClick:tt,children:n(`support.apply`)})]})]})]})]}),(0,S.jsx)(`div`,{className:`support-grid`,children:J.map(({slot:e,card:t,bonus:r},i)=>(0,S.jsxs)(`div`,{className:`support-slot`,children:[(0,S.jsx)(`button`,{type:`button`,className:`support-slot-card`,onClick:()=>Ye(i),"aria-label":`${We(i)} ${n(`support.card_select`)}`,children:t?(0,S.jsx)(ne,{card:t,showLevels:!0,masterRank:e.masterRank,skillLevel:e.skillLevel}):(0,S.jsxs)(`div`,{className:`support-empty-card`,children:[(0,S.jsx)(`span`,{children:`+`}),(0,S.jsx)(`span`,{children:i+1})]})}),(0,S.jsxs)(`div`,{className:`support-slot-meta`,children:[(0,S.jsx)(`span`,{children:se(t)===`birthday`?`BD`:t?`★${t.rarity}`:`-`}),(0,S.jsx)(`strong`,{children:g(r.total)})]}),(0,S.jsxs)(`div`,{className:`support-slot-controls`,children:[(0,S.jsx)(M,{value:e.masterRank,options:T,onChange:e=>Q(i,{masterRank:e}),prefix:n(`support.master_rank`)}),(0,S.jsx)(M,{value:e.skillLevel,options:ce,onChange:e=>Q(i,{skillLevel:e}),prefix:n(`support.skill`),formatOption:e=>n(`support.skill_level`,{v:e})})]})]},i))}),Ce&&(0,S.jsx)(`div`,{className:`support-modal-backdrop`,onMouseDown:()=>V(!1),children:(0,S.jsxs)(`div`,{className:`support-modal support-main-modal`,onMouseDown:e=>e.stopPropagation(),children:[(0,S.jsxs)(`div`,{className:`support-modal-header`,children:[(0,S.jsx)(`div`,{style:{display:`flex`,alignItems:`center`,gap:`12px`},children:(0,S.jsxs)(`div`,{children:[(0,S.jsx)(`h3`,{children:n(`support.main_deck`)}),(0,S.jsxs)(`p`,{children:[n(`support.event`),` `,g(X),` · `,n(`support.badge`),` `,g(Re)]})]})}),(0,S.jsxs)(`div`,{className:`support-modal-actions`,children:[(0,S.jsx)(`button`,{type:`button`,className:`support-modal-close`,onClick:qe,children:n(`support.main_theory`)}),(0,S.jsx)(`button`,{type:`button`,className:`support-modal-clear`,onClick:Ke,children:n(`support.reset_short`)}),(0,S.jsx)(`button`,{type:`button`,className:`support-modal-close`,onClick:()=>V(!1),children:n(`support.close`)})]})]}),(0,S.jsxs)(`div`,{className:`support-main-summary`,children:[(0,S.jsx)(`span`,{children:n(`support.main_deck_total`)}),(0,S.jsx)(`strong`,{children:g(Y)})]}),(0,S.jsx)(`div`,{className:`support-modal-scroll custom-scrollbar`,children:(0,S.jsx)(`div`,{className:`support-main-deck-grid`,children:Fe.map(({slot:e,rarityOption:t,bonus:r},i)=>{let a=!!e.rarityKey,o=t.canPickup;return(0,S.jsxs)(`div`,{className:`support-main-slot`,children:[(0,S.jsxs)(`div`,{className:`support-main-slot-header`,children:[(0,S.jsx)(`span`,{children:We(i)}),(0,S.jsx)(`strong`,{children:g(r.total)})]}),(0,S.jsx)(`div`,{className:`support-main-preview-wrap`,style:{cursor:`pointer`,transition:`transform 0.1s`},onClick:()=>{H(G),B(i)},onMouseOver:e=>e.currentTarget.style.transform=`scale(1.05)`,onMouseOut:e=>e.currentTarget.style.transform=`scale(1)`,title:n(`support.card_select`),children:(0,S.jsx)(he,{rarityKey:e.rarityKey,masterRank:e.masterRank,previewCharId:s,card:e.card,skillText:n(`support.skill_level`,{v:4}),emptyText:n(`support.empty`)})}),(0,S.jsxs)(`div`,{className:`support-main-control-grid`,children:[(0,S.jsx)(ge,{value:e.rarityKey,options:ue,onChange:e=>$(i,{rarityKey:e}),prefix:n(`support.rarity`)}),(0,S.jsx)(M,{value:e.masterRank,options:T,onChange:e=>$(i,{masterRank:e}),prefix:n(`support.master_rank`)})]}),(0,S.jsxs)(`div`,{className:`support-main-toggle-row`,children:[(0,S.jsx)(`button`,{type:`button`,className:`support-main-toggle ${e.typeMatched?`active`:``}`,onClick:()=>$(i,{typeMatched:!e.typeMatched}),disabled:!a,"aria-pressed":e.typeMatched,children:n(`support.type`)}),(0,S.jsx)(`button`,{type:`button`,className:`support-main-toggle ${e.featured?`active`:``}`,onClick:()=>$(i,{featured:!e.featured}),disabled:!a,"aria-pressed":e.featured,children:n(`support.featured`)}),(0,S.jsx)(`button`,{type:`button`,className:`support-main-toggle ${e.pickup?`active`:``}`,onClick:()=>$(i,{pickup:!e.pickup}),disabled:!o,"aria-pressed":e.pickup,children:n(`support.pickup`)})]}),(0,S.jsxs)(`div`,{className:`support-main-breakdown`,"aria-label":`${Ge(i)} ${n(`support.main_deck`)}`,children:[(0,S.jsxs)(`span`,{children:[n(`support.member`),` `,(0,S.jsx)(`b`,{children:g(r.member)})]}),(0,S.jsxs)(`span`,{children:[n(`support.featured`),` `,(0,S.jsx)(`b`,{children:g(r.character)})]}),(0,S.jsxs)(`span`,{children:[n(`support.type`),` `,(0,S.jsx)(`b`,{children:g(r.type)})]}),(0,S.jsxs)(`span`,{children:[n(`support.master_rank`),` `,(0,S.jsx)(`b`,{children:g(r.masterRank)})]})]})]},i)})})})]})}),(0,S.jsx)(te,{isOpen:L!==null||z!==null,isMain:z!==null,activeIndex:z===null?L===null?0:L:z,onClose:()=>{R(null),B(null)},onClear:()=>{z===null?Xe():$(z,{card:null,rarityKey:``})},onSelectCard:e=>{if(z!==null){let t=e.type===`Birthday`||e.type===`Anniversary`?`birthday`:`rarity${e.rarity}`;$(z,{card:e,rarityKey:t}),ke(f(e)),B(null)}else Je(e),R(null)},selectedCharId:s,pickerCharId:we,setPickerCharId:H,cards:P,cardsLoading:F,cardsError:I,unitMemberIds:q,activeSlotCardId:z===null?nt?.slot?.cardId:b[z]?.card?.id})]})};export{N as default};