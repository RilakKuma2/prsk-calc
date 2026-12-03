import React, { lazy, Suspense, useEffect, useState } from 'react';
import { useAuth } from '../../login';
import { readStorageItem } from '../../utils/safeStorage';
import { CARD_COLLECTION_KEY, CHARACTER_PROGRESS_KEY, RECOGNITION_UPDATED } from '../../utils/recognitionImport';
import { AREA_EFFECTS_KEY, SIMULATOR_AREA_EDITED, SIMULATOR_AREA_OPENED } from '../../utils/simulatorArea';

const AreaSettingsSync = lazy(() => import('./AreaSettingsSync'));
const CharacterProgressSync = lazy(() => import('./CharacterProgressSync'));
const CardCollectionSync = lazy(() => import('./CardCollectionSync'));
const MysekaiChecklistSync = lazy(() => import('./MysekaiChecklistSync'));

// Keep event listeners small; load the newer sync components only when used.
export default function RecognitionStateSync({ paused, onProgress, checklistActive = true, autoSaveEnabled }) {
    const { user } = useAuth();
    const localPollMs = autoSaveEnabled && user && !paused ? 500 : 0;
    const [cardsActive, setCardsActive] = useState(() => Boolean(readStorageItem(CARD_COLLECTION_KEY)));
    const [areaActive, setAreaActive] = useState(() => Boolean(readStorageItem(AREA_EFFECTS_KEY)));
    const [progressActive, setProgressActive] = useState(() => Boolean(readStorageItem(CHARACTER_PROGRESS_KEY)));
    const [checklistDataActive, setChecklistDataActive] = useState(() => ['mysekai-owned-fixtures','mysekai-owned-fixtures_P2','mysekai-owned-fixtures_P3','mysekai_seenDialogues','mysekai_seenDialogues_P2','mysekai_seenDialogues_P3'].some(key => Boolean(readStorageItem(key))));
    useEffect(() => { if (user?.id) setProgressActive(true); }, [user?.id]);
    useEffect(() => {
        const cards = event => { if (event.type !== RECOGNITION_UPDATED || event.detail?.kind === 'card') setCardsActive(true); };
        const area = () => setAreaActive(true), progress = () => setProgressActive(true);
        const checklist = () => setChecklistDataActive(true);
        window.addEventListener('mysekai-checklist-restored', checklist);
        window.addEventListener('mysekai-recognition-saved', checklist);
        window.addEventListener('card-recognition-saved', cards);
        window.addEventListener(RECOGNITION_UPDATED, cards);
        const areaEvents = [SIMULATOR_AREA_EDITED, SIMULATOR_AREA_OPENED, 'area-recognition-saved'];
        const progressEvents = ['character-progress-edited', 'character-progress-recognition-saved'];
        areaEvents.forEach(name => window.addEventListener(name, area));
        progressEvents.forEach(name => window.addEventListener(name, progress));
        return () => {
            window.removeEventListener('card-recognition-saved', cards);
            window.removeEventListener('mysekai-checklist-restored', checklist);
            window.removeEventListener('mysekai-recognition-saved', checklist);
            window.removeEventListener(RECOGNITION_UPDATED, cards);
            areaEvents.forEach(name => window.removeEventListener(name, area));
            progressEvents.forEach(name => window.removeEventListener(name, progress));
        };
    }, []);
    return <Suspense fallback={null}>
        {(cardsActive || user?.id) && <CardCollectionSync localPollMs={localPollMs} paused={paused} />}
        {(areaActive || user?.id) && <AreaSettingsSync localPollMs={localPollMs} paused={paused} activate />}
        {checklistActive && (checklistDataActive || user?.id) && <MysekaiChecklistSync localPollMs={localPollMs} paused={paused} />}
        {(progressActive || user?.id) && <CharacterProgressSync localPollMs={localPollMs} paused={paused} onProgress={onProgress} />}
    </Suspense>;
}
