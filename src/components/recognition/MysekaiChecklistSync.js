import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAccountState, useAuth, AccountStateConflictDialog } from '../../login';
import { createMysekaiStorageAdapter, normalizeMysekaiSnapshot, isMysekaiSnapshot, getMysekaiSnapshotStats,
    hasLocalMysekaiItems, hasMysekaiConflict, mergeMysekaiSnapshots, MYSEKAI_SYNC_NAMESPACE } from '../../utils/mysekaiChecklist';
import { loadRecognitionState, projectRecognizedNui, RECOGNITION_UPDATED } from '../../utils/recognitionImport';
import { uiText, useUiText } from '../../utils/uiText';

export default function MysekaiChecklistSync({ paused, localPollMs }) {
    const tx = useUiText();
    const { user } = useAuth(), [error, setError] = useState(''), [retry, setRetry] = useState(0), projected = useRef('');
    const storage = useMemo(() => createMysekaiStorageAdapter(), []);
    const sync = useAccountState({ namespace: MYSEKAI_SYNC_NAMESPACE, storage, normalize: normalizeMysekaiSnapshot, validate: isMysekaiSnapshot,
        isEmpty: value => getMysekaiSnapshotStats(value).total === 0,
        hasLocalOnly: hasLocalMysekaiItems, isConflict: hasMysekaiConflict, merge: mergeMysekaiSnapshots,
        enabled: !paused && Boolean(user), localPollMs, refreshOnFocus: true, flushOnHide: true, logLabel: '가구 · 대사 정보' });
    const { acceptExternalSave, setValue, value, status } = sync;
    useEffect(() => {
        const saved = event => { const info = event.detail || {}; if (info.userId === user?.id && isMysekaiSnapshot(info.local)) acceptExternalSave(info.local, info.snapshot); };
        window.addEventListener('mysekai-recognition-saved', saved);
        return () => window.removeEventListener('mysekai-recognition-saved', saved);
    }, [user?.id, acceptExternalSave]);
    useEffect(() => {
        const restored = event => {
            if (JSON.stringify(value) !== JSON.stringify(event.detail)) setValue(event.detail);
        };
        window.addEventListener('mysekai-checklist-restored', restored);
        return () => window.removeEventListener('mysekai-checklist-restored', restored);
    }, [value, setValue]);
    useEffect(() => {
        if (paused || !['ready', 'local-only'].includes(status)) return;
        const signature = JSON.stringify([user?.id, value]);
        if (projected.current === signature) return;
        let live = true;
        (async () => {
            if (Object.keys(value.presets[value.currentPreset].ownedFixtures).length) {
                const [runtime, response] = await Promise.all([loadRecognitionState(), fetch(`${process.env.PUBLIC_URL || ''}/nui-recognition/manifest.json`, { cache: 'no-cache' })]);
                if (!response.ok) throw Error(uiText('누이 보너스를 불러오지 못했어요. 다시 시도해주세요.'));
                const manifest = await response.json();
                if (!live) return;
                projectRecognizedNui(value, manifest, runtime.nuiBonuses);
            } else {
                projectRecognizedNui(value);
            }
            if (!live) return;
            projected.current = signature; setError('');
            window.dispatchEvent(new CustomEvent(RECOGNITION_UPDATED, { detail: { kind: 'furniture', preset: value.currentPreset } }));
        })().catch(error => { if (live) setError(error.message); });
        return () => { live = false; };
    }, [paused, user?.id, value, status, retry]);
    return <>
        {error && <div role="alert">{tx(error)} <button type="button" onClick={() => setRetry(value => value + 1)}>{tx('다시 시도')}</button></div>}
        {status === 'error' && <p role="alert">{tx('가구 · 대사 정보는 이 브라우저에 보관 중이에요. 계정 연결을 다시 확인해주세요.')}</p>}
        <AccountStateConflictDialog open={Boolean(sync.conflict)} title={tx('가구 · 대사 정보')} localSummary={tx('이 브라우저')} remoteSummary={tx('계정')} busy={status === 'saving'} onChoose={sync.resolveConflict} />
    </>;
}
