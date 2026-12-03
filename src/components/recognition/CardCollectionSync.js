import React, { useEffect, useRef, useState } from 'react';
import { useAccountState, useAuth, useUserStateApi, AccountStateConflictDialog } from '../../login';
import { loadRecognitionState, projectRecognizedCards, RECOGNITION_UPDATED } from '../../utils/recognitionImport';
import { uiText, useUiText } from '../../utils/uiText';

function SharedCardState({ runtime, paused, localPollMs }) {
    const tx = useUiText();
    const { user } = useAuth(), api = useUserStateApi();
    const [readyUser, setReadyUser] = useState(), [error, setError] = useState(''), [retry, setRetry] = useState(0);
    useEffect(() => {
        if (paused || !user || !api.isUserStateSyncConfigured()) return;
        let cancelled = false;
        (async () => {
            try {
                const state = await runtime.readCardAccount(api.getUserState, user.id);
                if (cancelled) return;
                if (state?.revision === 0) {
                    try { await api.putUserState(runtime.CARD_NAMESPACE, state.data, user.id, { expectedRevision: 0 }); }
                    catch (error) { if (error.status !== 409) throw error; }
                }
                if (!cancelled) { setError(''); setReadyUser(user.id); }
            } catch (error) { if (!cancelled) setError(error.message || uiText('계정의 카드 정보를 불러오지 못했어요.')); }
        })();
        return () => { cancelled = true; };
    }, [runtime, paused, user, api, retry]);
    const sync = useAccountState({ namespace: runtime.CARD_NAMESPACE, storage: runtime.CARD_STORAGE,
        normalize: runtime.normalizeCards, validate: runtime.isCardState,
        isEmpty: value => Object.keys(runtime.cardFields(value)).length === 0,
        hasLocalOnly: (local, remote, dirty) => dirty && JSON.stringify(local) !== JSON.stringify(remote),
        isConflict: (local, remote, dirty) => dirty && runtime.cardPlan(local, remote).conflicts.length > 0,
        merge: (local, remote) => runtime.applyCardFields(remote, runtime.cardFields(local)),
        enabled: !paused && (!user || readyUser === user.id), localPollMs: readyUser === user?.id ? localPollMs : 0,
        refreshOnFocus: true, flushOnHide: true, logLabel: '카드 보유 정보' });
    const { acceptExternalSave, value, status } = sync;
    const projected = useRef('');
    useEffect(() => {
        const saved = event => { if (event.detail?.userId === user?.id) acceptExternalSave(event.detail.value, event.detail.savedValue); };
        window.addEventListener(runtime.CARD_RECOGNITION_SAVED, saved);
        return () => window.removeEventListener(runtime.CARD_RECOGNITION_SAVED, saved);
    }, [runtime, user?.id, acceptExternalSave]);
    useEffect(() => {
        if (paused || !['ready', 'local-only'].includes(status) || (user && readyUser !== user.id)) return;
        const signature = JSON.stringify([user?.id, value]);
        if (signature === projected.current) return;
        try {
            projectRecognizedCards(value, runtime.cardFields(value));
            projected.current = signature;
            window.dispatchEvent(new CustomEvent(RECOGNITION_UPDATED, { detail: { kind: 'card' } }));
        } catch (error) { setError(error.message || uiText('카드 수치를 이 브라우저에 반영하지 못했어요.')); }
    }, [runtime, paused, user, readyUser, value, status, retry]);
    return <>
        {error && <div role="alert">{tx(error)} <button type="button" onClick={() => setRetry(value => value + 1)}>{tx('다시 시도')}</button></div>}
        {status === 'error' && <p role="alert">{tx('카드 정보는 이 브라우저에 보관 중이에요. 계정 연결을 다시 확인해주세요.')}</p>}
        <AccountStateConflictDialog open={Boolean(sync.conflict)} title={tx('카드 보유 · 마랭 · 스킬 정보')}
            localSummary={tx('이 브라우저 · {n}종', { n: sync.conflict?.local.ownedCardIds.length || 0 })}
            remoteSummary={tx('계정 · {n}종', { n: sync.conflict?.remote.ownedCardIds.length || 0 })}
            busy={status === 'saving'} onChoose={sync.resolveConflict} />
    </>;
}

export default function CardCollectionSync(props) {
    const tx = useUiText();
    const [runtime, setRuntime] = useState(null), [error, setError] = useState(''), [retry, setRetry] = useState(0);
    useEffect(() => {
        let live = true;
        loadRecognitionState().then(value => { if (live) { setRuntime(value); setError(''); } })
            .catch(error => { if (live) setError(error.message); });
        return () => { live = false; };
    }, [retry]);
    if (runtime) return <SharedCardState {...props} runtime={runtime} />;
    return error ? <div role="alert">{tx(error)} <button type="button" onClick={() => setRetry(value => value + 1)}>{tx('다시 시도')}</button></div> : null;
}
