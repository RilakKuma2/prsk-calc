import React from 'react';
import { purgeStaticAssetCache } from '../../utils/staleAssetRecovery';
import { readStorageItem } from '../../utils/safeStorage';

const HEAL_STORAGE_KEY = 'prsk-calc:render-heal';
const HEAL_WINDOW_MS = 120_000;
const HEAL_LIMIT = 2;
const PURGE_TIMEOUT_MS = 6_000;

const MESSAGES = {
    ko: { loading: '불러오는 중...', failed: '화면을 불러오지 못했어요.', reload: '새로고침' },
    ja: { loading: '読み込み中...', failed: '画面を読み込めませんでした。', reload: '再読み込み' },
    en: { loading: 'Loading...', failed: 'The page could not be loaded.', reload: 'Reload' },
};

const getMessages = () => MESSAGES[readStorageItem('language')] || MESSAGES.ko;

// Allow a couple of automatic repairs per window so a real bug cannot loop.
const takeHealAttempt = () => {
    try {
        const now = Date.now();
        let state = JSON.parse(window.sessionStorage.getItem(HEAL_STORAGE_KEY) || 'null');
        if (!state || !Number.isFinite(state.t) || now - state.t > HEAL_WINDOW_MS) state = { t: now, c: 0 };
        if (state.c >= HEAL_LIMIT) return false;
        window.sessionStorage.setItem(HEAL_STORAGE_KEY, JSON.stringify({ t: state.t, c: state.c + 1 }));
        return true;
    } catch {
        return false;
    }
};

const reloadFresh = () => {
    try {
        const url = new URL(window.location.href);
        url.searchParams.set('__asset_retry', String(Date.now()));
        window.location.replace(url.toString());
    } catch {
        window.location.reload();
    }
};

// Re-download every /static/ file this page used and drop CacheStorage, then
// reload. User data in localStorage is untouched.
const repairAndReload = async () => {
    try {
        await Promise.race([
            purgeStaticAssetCache(window, [], { force: true }),
            new Promise(resolve => window.setTimeout(resolve, PURGE_TIMEOUT_MS)),
        ]);
    } catch {
        // Reload anyway.
    }
    try {
        if (window.caches?.keys) {
            const keys = await window.caches.keys();
            await Promise.all(keys.map(key => window.caches.delete(key)));
        }
    } catch {
        // CacheStorage is optional.
    }
    reloadFresh();
};

// Root fallback: any render error used to unmount the whole app into a white
// screen. Repair the caches and reload automatically instead; only when that
// keeps failing show a plain reload button. Inline styles keep it readable even
// if the app stylesheet is what failed.
export default class AppErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { error: null, componentStack: '', healing: false };
    }

    static getDerivedStateFromError(error) {
        return { error };
    }

    componentDidCatch(error, info) {
        console.error('App render failed', error, info?.componentStack);
        const componentStack = info?.componentStack || '';
        if (takeHealAttempt()) {
            this.setState({ componentStack, healing: true });
            repairAndReload();
        } else {
            this.setState({ componentStack });
        }
    }

    render() {
        const { error, componentStack, healing } = this.state;
        if (!error) return this.props.children;

        const text = getMessages();
        const wrapperStyle = {
            maxWidth: 360, margin: '30vh auto 0', padding: '0 16px', textAlign: 'center',
            fontFamily: 'system-ui, sans-serif', color: '#4b5563', fontSize: 14,
        };

        if (healing) return <div style={wrapperStyle}>{text.loading}</div>;

        const errorText = `${error?.name || 'Error'}: ${error?.message || String(error)}`;
        const stack = componentStack.split('\n').map(line => line.trim()).filter(Boolean).slice(0, 6).join('\n');

        return (
            <div role="alert" style={wrapperStyle}>
                <p style={{ margin: '0 0 12px' }}>{text.failed}</p>
                <button
                    type="button"
                    onClick={repairAndReload}
                    style={{ padding: '10px 16px', borderRadius: 10, border: 'none', fontWeight: 700, fontSize: 14, background: '#6366f1', color: '#fff', cursor: 'pointer' }}
                >
                    {text.reload}
                </button>
                <pre style={{ marginTop: 16, textAlign: 'left', fontSize: 11, whiteSpace: 'pre-wrap', wordBreak: 'break-all', background: '#f3f4f6', color: '#374151', borderRadius: 8, padding: 10, userSelect: 'text' }}>
                    {errorText}
                    {stack ? `\n\n${stack}` : ''}
                    {`\n\n${navigator.userAgent}`}
                </pre>
            </div>
        );
    }
}
