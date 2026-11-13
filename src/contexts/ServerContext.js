import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getSelectedServer, getServerConfig, normalizeServer, saveSelectedServer, SERVER_STORAGE_KEY } from '../config/servers';

const ServerContext = createContext(null);

export function ServerProvider({ children }) {
    const [server, setValue] = useState(getSelectedServer);
    const setServer = useCallback(value => {
        const next = normalizeServer(value);
        saveSelectedServer(next);
        setValue(next);
    }, []);
    useEffect(() => {
        const onStorage = event => {
            if (event.key === SERVER_STORAGE_KEY) setValue(normalizeServer(event.newValue));
        };
        window.addEventListener('storage', onStorage);
        return () => window.removeEventListener('storage', onStorage);
    }, []);
    const value = useMemo(() => ({ server, setServer, ...getServerConfig(server) }), [server, setServer]);
    return <ServerContext.Provider value={value}>{children}</ServerContext.Provider>;
}

export function useServer() {
    const context = useContext(ServerContext);
    return context || { server: getSelectedServer(), setServer: saveSelectedServer, ...getServerConfig() };
}
