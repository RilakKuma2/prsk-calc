import React, { useEffect, useMemo, useState } from 'react';
import { useAccountState, useAuth, AccountStateConflictDialog } from '../../login';
import { useTranslation } from '../../contexts/LanguageContext';
import { readStorageItem } from '../../utils/safeStorage';
import { AREA_EFFECTS_KEY, SIMULATOR_AREA_EDITED, SIMULATOR_AREA_OPENED } from '../../utils/simulatorArea';
import { loadRecognitionState, projectRecognizedAreas, RECOGNITION_UPDATED } from '../../utils/recognitionImport';

function SharedAreaState({ runtime, paused, localPollMs }) {
    const { t } = useTranslation();
    const { user } = useAuth();
    const storage = useMemo(() => ({ ...runtime.AREA_STORAGE, write: value => {
        if (JSON.stringify(runtime.AREA_STORAGE.read()) !== JSON.stringify(value)) runtime.AREA_STORAGE.write(value);
    } }), [runtime]);
    const sync = useAccountState({ namespace: storage.namespace, storage, normalize: runtime.normalizeAreaEffects,
        validate: value => Boolean(runtime.AREA_STORAGE.parse(value)),
        isEmpty: value => Object.keys(value.effects).length === 0,
        hasLocalOnly: (local, remote, dirty) => dirty && JSON.stringify(local) !== JSON.stringify(remote),
        isConflict: (local, remote, dirty) => dirty && Object.entries(local.effects).some(([key, value]) => key in remote.effects && remote.effects[key] !== value),
        merge: (local, remote) => {
            const effects = { ...remote.effects, ...local.effects }, common = effects.multiUnit || 0;
            for (const key of Object.keys(effects)) if (key.startsWith('character:')) {
                const source = key in local.effects ? local.effects : remote.effects;
                effects[key] = Math.max(0, effects[key] + common - (source.multiUnit || 0));
            }
            return runtime.normalizeAreaEffects({ effects });
        }, enabled: !paused, saveDelayMs: 1000, localPollMs, refreshOnFocus: true, flushOnHide: true,
    });
    const { setValue, acceptExternalSave, value } = sync;
    useEffect(() => {
        const edit = () => setValue(runtime.AREA_STORAGE.read());
        const saved = event => { if (event.detail?.userId === user?.id) acceptExternalSave(event.detail.value, event.detail.savedValue); };
        window.addEventListener(SIMULATOR_AREA_EDITED, edit);
        window.addEventListener('area-recognition-saved', saved);
        return () => { window.removeEventListener(SIMULATOR_AREA_EDITED, edit); window.removeEventListener('area-recognition-saved', saved); };
    }, [runtime, user?.id, setValue, acceptExternalSave]);
    useEffect(() => {
        if (paused || !['ready', 'local-only'].includes(sync.status) || !Object.keys(value.effects).length) return;
        projectRecognizedAreas(value, runtime.areaFields(value));
        window.dispatchEvent(new CustomEvent(RECOGNITION_UPDATED, { detail: { kind: 'area' } }));
    }, [runtime, value, paused, sync.status]);
    return <AccountStateConflictDialog open={Boolean(sync.conflict)} title={t('support.area')}
        localSummary={`${Object.keys(sync.conflict?.local.effects || {}).length}`} remoteSummary={`${Object.keys(sync.conflict?.remote.effects || {}).length}`}
        busy={sync.status === 'saving'} onChoose={sync.resolveConflict} />;
}

// Keep the existing account hook alive after the simulator closes. The shared
// recognition module is loaded only after area data or the simulator is used.
export default function AreaSettingsSync({ paused = false, activate = false, localPollMs }) {
    const [active, setActive] = useState(() => activate || Boolean(readStorageItem(AREA_EFFECTS_KEY)));
    const [runtime, setRuntime] = useState(null);
    useEffect(() => {
        let live = true;
        const load = () => { setActive(true); loadRecognitionState().then(value => { if (live) setRuntime(value); }).catch(() => {}); };
        if (active) load();
        window.addEventListener(SIMULATOR_AREA_EDITED, load);
        window.addEventListener(SIMULATOR_AREA_OPENED, load);
        window.addEventListener('area-recognition-saved', load);
        return () => { live = false; window.removeEventListener(SIMULATOR_AREA_EDITED, load); window.removeEventListener(SIMULATOR_AREA_OPENED, load); window.removeEventListener('area-recognition-saved', load); };
    }, [active]);
    return runtime ? <SharedAreaState runtime={runtime} paused={paused} localPollMs={localPollMs} /> : null;
}
