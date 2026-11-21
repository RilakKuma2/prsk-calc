import { createContext } from 'react';

// Kept apart from LanguageProvider, which imports the locale files. Editing a locale makes
// HMR re-run that module; a context created there would be replaced while mounted
// providers or consumers still hold the old one, so useTranslation() returned undefined.
export const LanguageContext = createContext();
