import { API_BASE_URL, ASSET_BASE_URL, DECK_WORKER_API_URL, DECK_FALLBACK_WORKER_API_URL, joinUrl } from './env';
import { readStorageItem, writeStorageItem } from '../utils/safeStorage';

export const KOREAN_RANKING_RANKS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20, 30, 40, 50, 100, 200, 300, 400, 500, 1000];

export const SERVER_STORAGE_KEY = 'prskCalcServerV1';
export const normalizeServer = value => value === 'kr' ? 'kr' : 'jp';
export const getSelectedServer = () => normalizeServer(readStorageItem(SERVER_STORAGE_KEY));
export const saveSelectedServer = server => writeStorageItem(SERVER_STORAGE_KEY, normalizeServer(server));

export const getServerConfig = (server = getSelectedServer()) => {
    const isKorean = normalizeServer(server) === 'kr';
    const assetBase = isKorean ? 'https://kasset.rilaksekai.com' : (ASSET_BASE_URL || 'https://asset.rilaksekai.com');
    return {
        isKorean,
        assetBase,
        suiteBase: joinUrl(assetBase, 'suite'),
        eventsUrl: isKorean ? joinUrl(assetBase, 'suite/events.json') : joinUrl(API_BASE_URL || 'https://api.rilaksekai.com', 'api/events'),
        cardsUrl: isKorean ? joinUrl(assetBase, 'suite/cards.json') : joinUrl(API_BASE_URL || 'https://api.rilaksekai.com', 'api/cards'),
        deckApi: isKorean ? 'https://krapi.rilaksekai.com/api' : DECK_WORKER_API_URL,
        deckFallbackApi: isKorean ? null : DECK_FALLBACK_WORKER_API_URL,
        rankingUrl: isKorean ? 'https://kr.rilaksekai.com/' : 'https://run.rilaksekai.com/',
        predictionUrl: joinUrl(API_BASE_URL || 'https://api.rilaksekai.com', isKorean ? 'api/eventcut_predictions_kr' : 'api/ranking'),
    };
};
