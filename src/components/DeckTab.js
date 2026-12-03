import React, { Suspense, lazy, useState, useEffect, useLayoutEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from '../contexts/LanguageContext';
import { useServer } from '../contexts/ServerContext';
import { BLOOM_LEVELS, calculateInternalValueFromDeck, calculateInternalValue, calculateSlotSkillValues, getDeckValue } from '../utils/deckUtils';
import { numberOrDefault } from '../utils/numbers';
import { readStorageItem, removeStorageItem, writeStorageItem } from '../utils/safeStorage';
import { loadDeckFromFriendCode, describeDeckLoadError, collectOwnedSkillLevels } from '../utils/deckLoader';
import { useAuth } from '../login';
import { characterBirthdays } from '../data/characterBirthdays';
import EventBonusCalculatorModal from './common/EventBonusCalculatorModal';
import EventOverrideDropdown from './common/EventOverrideDropdown';
import CustomSelectDropdown from './common/CustomSelectDropdown';
import AccountImportButton from './recognition/AccountImportButton';
import {
    EVENT_ATTRS, EVENT_UNITS, ORIGINAL_CHAR_UNIT, VS_CHAR_IDS,
    DEFAULT_AUTO_EVENT_OVERRIDE, loadAutoEventOverride, getAutoEventOverrideCache, watchAutoEventOverride
} from '../utils/eventInfoUtils';
import { uiText, useUiText } from '../utils/uiText';

const AutoTab = lazy(() => import('./AutoTab'));
const PowerTab = lazy(() => import('./PowerTab'));
const StandaloneRecommendation = lazy(() => import('./eventDeck/StandaloneRecommendation'));

// Bloom Fes Awakening skill levels: [base%, max%]


const SKILL_LEVEL_OPTIONS = [1, 2, 3, 4];


const ResultTabFallback = () => (
    <div className="flex justify-center py-6 text-sm font-medium text-gray-400">
        {uiText('불러오는 중...')}
    </div>
);

const DECK_INPUT_CLASS = 'deck-input-control w-28 text-center bg-gray-50 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-purple-500';
const DECK_LOADED_CONTROL_CLASS = 'deck-loaded-control w-28 text-center rounded-lg px-2 py-1.5 font-medium cursor-pointer transition-colors';

const DeckInputSection = ({ children, className = '' }) => (
    <div className={`deck-input-section ${className}`}>
        {children}
    </div>
);

const DeckInputHeader = ({ label, extraHeader }) => (
    <div className="deck-input-header">
        <div className="deck-input-label-cell" />
        <div className="deck-input-center-cell">
            <span className="font-bold text-gray-700">{label}</span>
        </div>
        <div className="deck-input-side-cell deck-input-header-side">
            {extraHeader && (
                <span className="font-bold text-xs text-indigo-600">{extraHeader}</span>
            )}
        </div>
    </div>
);

const DeckInputRow = ({ label, side, children }) => (
    <div className="deck-input-row">
        <div className="deck-input-label-cell">
            <label className="whitespace-nowrap font-bold text-gray-700">{label}</label>
        </div>
        <div className="deck-input-center-cell">
            {children}
        </div>
        <div className="deck-input-side-cell">
            {side && (
                <div className="deck-input-side-content">
                    {side}
                </div>
            )}
        </div>
    </div>
);

const SkillLevelDropdown = ({ value, onChange }) => {
    const [isOpen, setIsOpen] = useState(false);
    const containerRef = useRef(null);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (containerRef.current && !containerRef.current.contains(event.target)) {
                setIsOpen(false);
            }
        };
        const close = () => setIsOpen(false);

        if (isOpen) {
            document.addEventListener('mousedown', handleClickOutside);
            window.addEventListener('scroll', close, { capture: true });
            window.addEventListener('resize', close);
        }
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            window.removeEventListener('scroll', close, { capture: true });
            window.removeEventListener('resize', close);
        };
    }, [isOpen]);

    return (
        <div className="relative inline-block" ref={containerRef}>
            <button
                type="button"
                onClick={() => setIsOpen(prev => !prev)}
                className="min-w-[60px] h-[28px] inline-flex items-center justify-center gap-0.5 rounded-md border border-blue-200 bg-blue-50 px-1.5 text-xs font-medium text-blue-700 shadow-sm hover:bg-blue-100 focus:outline-none focus:ring-1 focus:ring-blue-300"
            >
                <span>SLv.{value}</span>
                <svg className={`w-2.5 h-2.5 text-blue-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7" />
                </svg>
            </button>
            {isOpen && (
                <div className="absolute top-full left-1/2 z-50 mt-1 -translate-x-1/2 rounded-lg bg-white shadow-xl ring-1 ring-black/10 overflow-hidden animate-fade-in">
                    <div className="p-1">
                        {SKILL_LEVEL_OPTIONS.map(option => (
                            <button
                                key={option}
                                type="button"
                                onClick={() => {
                                    onChange(option);
                                    setIsOpen(false);
                                }}
                                className={`block w-[60px] rounded-md px-2 py-1.5 text-center text-xs font-medium transition-colors ${Number(value) === option
                                    ? 'bg-blue-500 text-white'
                                    : 'text-gray-700 hover:bg-blue-50 hover:text-blue-700'
                                    }`}
                            >
                                SLv.{option}
                            </button>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
};



const notifyFriendLoad = (message, type = 'loading', id) => window.dispatchEvent(new CustomEvent('show-toast', {
        detail: { message, type, id, duration: type === 'loading' ? 0 : type === 'error' ? 7000 : 3000 },
    }));

function DeckTab({ surveyData, setSurveyData, subPath }) {
    const { user, updateFriendCode } = useAuth();
    const { isKorean } = useServer();
    const friendCodeStorageKey = isKorean ? 'savedFriendCode_kr' : 'savedFriendCode';
    const { t, language } = useTranslation();
    const tx = useUiText();
    const navigate = useNavigate();

    // Map subPath to view key
    const getViewFromSubPath = (sp) => {
        if (sp === 'auto') return 'auto';
        return 'power'; // default to 'power' (ep)
    };

    // Active deck selector (1, 2, 3) - Default to value from surveyData or 1
    const [activeDeckNum, setActiveDeckNum] = useState(surveyData.activeDeckNum || 1);

    // Sync local activeDeckNum when surveyData.activeDeckNum changes externally
    useEffect(() => {
        if (surveyData.activeDeckNum && surveyData.activeDeckNum !== activeDeckNum) {
            setActiveDeckNum(surveyData.activeDeckNum);
        }
    }, [surveyData.activeDeckNum, activeDeckNum]);

    // Result view selector - Sync with URL subPath
    const [activeResultView, setActiveResultView] = useState(getViewFromSubPath(subPath)); // 'auto', 'power'

    // Load Friend Code Modal State
    const [showLoadModal, setShowLoadModal] = useState(false);
    const [showEventBonusCalc, setShowEventBonusCalc] = useState(false);
    const [showRecommendation, setShowRecommendation] = useState(false);
    const [focusedManualSkill, setFocusedManualSkill] = useState(null);
    const [focusedLoadedField, setFocusedLoadedField] = useState('');
    const [eventOverride, setEventOverride] = useState({ attr: '', unit: '', detailOpen: false, characters: {}, characterOrder: [] });
    const [autoEventOverride, setAutoEventOverride] = useState(DEFAULT_AUTO_EVENT_OVERRIDE);
    const scrollRestoreFramesRef = useRef({ first: null, second: null });
    const [friendCode, setFriendCode] = useState(() => {
        return readStorageItem(friendCodeStorageKey, '');
    });
    const [saveFriendCode, setSaveFriendCode] = useState(false);

    useEffect(() => {
        if (user && !isKorean) {
            if (user.saveFriendCode) {
                setSaveFriendCode(true);
                if (user.friendCode) {
                    setFriendCode(user.friendCode);
                    writeStorageItem(friendCodeStorageKey, user.friendCode);
                }
            } else {
                setSaveFriendCode(false);
            }
        }
    }, [user, isKorean, friendCodeStorageKey]);

    useEffect(() => {
        if (friendCode) {
            writeStorageItem(friendCodeStorageKey, friendCode);
        } else {
            removeStorageItem(friendCodeStorageKey);
        }
    }, [friendCode, friendCodeStorageKey]);

    useEffect(() => () => {
        if (scrollRestoreFramesRef.current.first) cancelAnimationFrame(scrollRestoreFramesRef.current.first);
        if (scrollRestoreFramesRef.current.second) cancelAnimationFrame(scrollRestoreFramesRef.current.second);
    }, []);

    const scheduleScrollRestore = (scrollY) => {
        if (scrollRestoreFramesRef.current.first) cancelAnimationFrame(scrollRestoreFramesRef.current.first);
        if (scrollRestoreFramesRef.current.second) cancelAnimationFrame(scrollRestoreFramesRef.current.second);
        scrollRestoreFramesRef.current.first = requestAnimationFrame(() => {
            scrollRestoreFramesRef.current.second = requestAnimationFrame(() => {
                window.scrollTo(0, scrollY);
                scrollRestoreFramesRef.current = { first: null, second: null };
            });
        });
    };
    const friendRequest = useRef(null);
    const cancelFriendRequest = () => {
        const request = friendRequest.current;
        if (!request) return;
        friendRequest.current = null;
        request.abort();
        window.dispatchEvent(new CustomEvent('dismiss-toast', { detail: request.signal }));
    };
    useLayoutEffect(() => cancelFriendRequest, []);
    const [isLoadingFriend, setIsLoadingFriend] = useState(false);
    const [friendLoadError, setFriendLoadError] = useState('');

    const [mountedResultViews, setMountedResultViews] = useState(() => ({
        [getViewFromSubPath(subPath)]: true,
    }));

    // Update activeResultView when subPath changes (e.g., browser back/forward)
    useEffect(() => {
        setActiveResultView(getViewFromSubPath(subPath));
    }, [subPath]);

    useEffect(() => {
        setMountedResultViews(prev => (
            prev[activeResultView] ? prev : { ...prev, [activeResultView]: true }
        ));
    }, [activeResultView]);

    useEffect(() => {
        let cancelled = false;
        let idleId = null;
        let timeoutId = null;
        let delayId = null;

        const prefetchCurrentEventInBackground = async () => {
            if (cancelled) return;
            try {
                await loadAutoEventOverride();
            } catch (err) {
                console.warn('Failed to load current event info', err);
            }
        };

        const scheduleIdlePrefetch = () => {
            if (cancelled) return;
            if ('requestIdleCallback' in window) {
                idleId = window.requestIdleCallback(prefetchCurrentEventInBackground, { timeout: 8000 });
            } else {
                timeoutId = window.setTimeout(prefetchCurrentEventInBackground, 2000);
            }
        };

        const scheduleAfterPageLoad = () => {
            if (cancelled) return;
            delayId = window.setTimeout(scheduleIdlePrefetch, 1500);
        };

        if (document.readyState === 'complete') {
            scheduleAfterPageLoad();
        } else {
            window.addEventListener('load', scheduleAfterPageLoad, { once: true });
        }

        return () => {
            cancelled = true;
            window.removeEventListener('load', scheduleAfterPageLoad);
            if (idleId !== null && 'cancelIdleCallback' in window) {
                window.cancelIdleCallback(idleId);
            }
            if (timeoutId !== null) {
                window.clearTimeout(timeoutId);
            }
            if (delayId !== null) {
                window.clearTimeout(delayId);
            }
        };
    }, []);

    useEffect(() => {
        if (!showLoadModal) return;
        return watchAutoEventOverride(setAutoEventOverride, err => {
            console.warn('Failed to load current event info', err);
        });
    }, [showLoadModal]);

    const getCharData = (charId) => {
        const id = String(charId).padStart(2, '0');
        return characterBirthdays.find(c => c.image === id);
    };

    const getCharName = (charId) => {
        const charData = getCharData(charId);
        if (!charData) return String(charId);
        if (language === 'ja') return charData.nameJa;
        if (language === 'en') return charData.nameEn;
        return charData.nameKo;
    };

    const buildEventOverrideForRequest = () => {
        const hasManualCharacters = Object.keys(eventOverride.characters || {}).length > 0;
        return {
            attr: eventOverride.attr,
            unit: eventOverride.unit,
            characters: hasManualCharacters ? eventOverride.characters : {},
        };
    };

    const updateEventUnit = (unitKey) => {
        setEventOverride(prev => {
            if (unitKey === 'mix') {
                return { ...prev, unit: '', detailOpen: true };
            }
            return {
                ...prev,
                unit: unitKey,
                detailOpen: false,
                characters: {},
                characterOrder: [],
            };
        });
    };

    const toggleEventCharacter = (charId) => {
        setEventOverride(prev => {
            const nextCharacters = { ...(prev.characters || {}) };
            let nextOrder = [...(prev.characterOrder || [])].filter(id => id !== charId);
            if (nextCharacters[charId]) {
                delete nextCharacters[charId];
            } else {
                if (nextOrder.length >= 5) {
                    const oldestId = nextOrder.shift();
                    delete nextCharacters[oldestId];
                }
                nextCharacters[charId] = charId >= 21 ? (prev.unit || EVENT_UNITS[0].key) : ORIGINAL_CHAR_UNIT[charId];
                nextOrder.push(charId);
            }
            return { ...prev, characters: nextCharacters, characterOrder: nextOrder };
        });
    };

    const updateVsEventUnit = (charId, unitKey) => {
        setEventOverride(prev => ({
            ...prev,
            characters: {
                ...(prev.characters || {}),
                [charId]: unitKey,
            },
        }));
    };

    // Manual internal value state for power view
    const [manualInternalValue, setManualInternalValue] = useState('');
    const activeDeckKey = `deck${activeDeckNum}`;
    const isManualInternalEdit = surveyData.unifiedDecks?.[activeDeckKey]?.isManualInternalEdit || false;
    const isManualTotalPowerEdit = !!surveyData.unifiedDecks?.[activeDeckKey]?.isManualTotalPowerEdit;
    const isManualEventBonusEdit = !!surveyData.unifiedDecks?.[activeDeckKey]?.isManualEventBonusEdit;
    // Detailed room skills input state
    const showDetailedInput = surveyData.unifiedDecks?.[activeDeckKey]?.isDetailedInput || false;
    const detailedRoomSkills = surveyData.unifiedDecks?.[activeDeckKey]?.detailedSkills || {
        encore: '',
        member1: '',
        member2: '',
        member3: '',
        member4: ''
    };

    // Get current deck for calculations
    const getActiveDeck = () => surveyData.unifiedDecks?.[`deck${activeDeckNum}`] || {};

    // Sync manualInternalValue with unifiedDecks internalValue
    useEffect(() => {
        const deckInternalValue = surveyData.unifiedDecks?.[activeDeckKey]?.internalValue;
        setManualInternalValue(deckInternalValue ?? '');
    }, [surveyData.unifiedDecks, activeDeckKey]);

    // Initialize unified decks if not exists
    useEffect(() => {
        const uDecks = surveyData.unifiedDecks;
        if (!uDecks || !uDecks.deck1 || !uDecks.deck2 || !uDecks.deck3) {
            setSurveyData(prev => {
                const existing = prev.unifiedDecks || {};
                const defaultDeck = { totalPower: '', skillLeader: '', skillMember2: '', skillMember3: '', skillMember4: '', skillMember5: '', eventBonus: '', internalValue: '', isManualInternalEdit: false, detailedSkills: { encore: '', member1: '', member2: '', member3: '', member4: '' }, isDetailedInput: false };
                return {
                    ...prev,
                    unifiedDecks: {
                        deck1: existing.deck1 || {
                            totalPower: getDeckValue(prev.autoDeck, 'totalPower', ''),
                            skillLeader: getDeckValue(prev.autoDeck, 'skillLeader', ''),
                            skillMember2: getDeckValue(prev.autoDeck, 'skillMember2', ''),
                            skillMember3: getDeckValue(prev.autoDeck, 'skillMember3', ''),
                            skillMember4: getDeckValue(prev.autoDeck, 'skillMember4', ''),
                            skillMember5: getDeckValue(prev.autoDeck, 'skillMember5', ''),
                            eventBonus: getDeckValue(prev.autoDeck, 'eventBonus', ''),
                            internalValue: '',
                            isManualInternalEdit: false,
                            detailedSkills: { encore: '', member1: '', member2: '', member3: '', member4: '' },
                            isDetailedInput: false
                        },
                        deck2: existing.deck2 || { ...defaultDeck },
                        deck3: existing.deck3 || { ...defaultDeck },
                        activeDeck: prev.activeDeckNum || 1
                    }
                };
            });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Get current deck values
    const currentDeck = surveyData.unifiedDecks?.[`deck${activeDeckNum}`] || {};
    const { totalPower, skillLeader, skillMember2, skillMember3, skillMember4, skillMember5, eventBonus } = currentDeck;

    // Bloom Fes Awakening state
    const useBloomFes = currentDeck.useBloomFes || false;
    const bloomLevels = currentDeck.bloomLevels || { leader: 0, member2: 0, member3: 0, member4: 0, member5: 0 };

    // Update bloom fes toggle
    const updateUseBloomFes = (checked) => {
        setSurveyData(prev => {
            const currentDeck = prev.unifiedDecks?.[`deck${activeDeckNum}`];
            const updatedDeck = {
                ...currentDeck,
                useBloomFes: checked,
                bloomLevels: currentDeck?.bloomLevels || { leader: 0, member2: 0, member3: 0, member4: 0, member5: 0 }
            };

            // Recalculate internal value when toggling bloom fes
            const preciseInternalVal = calculateInternalValueFromDeck(updatedDeck);
            const internalVal = Math.floor(preciseInternalVal / 10) * 10;

            // If manual override is active, checking logic might be complex.
            // But usually toggling a feature like this implies we want to see the effect.
            // However, to be consistent with updateDeck, we respect manual override unless it's considered a "skill update".
            // Toggling bloom fes IS a skill update effectively.
            // Let's force update if it affects skills.
            const finalInternalValue = String(internalVal);
            // We force update and reset manual flag because this is a significant mode change affecting skills

            return {
                ...prev,
                unifiedDecks: {
                    ...prev.unifiedDecks,
                    [`deck${activeDeckNum}`]: {
                        ...updatedDeck,
                        internalValue: finalInternalValue,
                        isManualInternalEdit: false // Reset manual edit on toggle
                    }
                }
            };
        });
    };

    // Update bloom level for a specific member
    const updateBloomLevel = (memberKey, level) => {
        setSurveyData(prev => {
            const currentDeck = prev.unifiedDecks?.[`deck${activeDeckNum}`];
            const updatedDeck = {
                ...currentDeck,
                bloomLevels: {
                    ...currentDeck?.bloomLevels,
                    [memberKey]: level
                }
            };

            // Recalculate internal value
            const preciseInternalVal = calculateInternalValueFromDeck(updatedDeck);
            const internalVal = Math.floor(preciseInternalVal / 10) * 10;

            return {
                ...prev,
                unifiedDecks: {
                    ...prev.unifiedDecks,
                    [`deck${activeDeckNum}`]: {
                        ...updatedDeck,
                        internalValue: String(internalVal),
                        isManualInternalEdit: false // Reset manual edit on change
                    }
                }
            };
        });
    };

    // Update loaded deck skill level for a specific member
    const updateDeckLoadedSkillLevel = (memberKey, level) => {
        setSurveyData(prev => {
            const currentDeckData = prev.unifiedDecks?.[`deck${activeDeckNum}`] || {};

            const updatedLoadedSkillLevels = {
                ...(currentDeckData.loadedSkillLevels || {}),
                [memberKey]: level
            };

            let skillVal = currentDeckData[`skill${memberKey === 'leader' ? 'Leader' : memberKey.charAt(0).toUpperCase() + memberKey.slice(1)}`];

            if (level !== null && currentDeckData.loadedSkillRanges?.[memberKey]) {
                skillVal = currentDeckData.loadedSkillRanges[memberKey][level];
            }

            const skillKey = memberKey === 'leader' ? 'skillLeader' : `skill${memberKey.charAt(0).toUpperCase() + memberKey.slice(1)}`;

            const updatedDeck = {
                ...currentDeckData,
                loadedSkillLevels: updatedLoadedSkillLevels,
                [skillKey]: skillVal
            };

            const preciseInternalVal = calculateInternalValueFromDeck(updatedDeck);
            const internalVal = Math.floor(preciseInternalVal / 10) * 10;

            return {
                ...prev,
                unifiedDecks: {
                    ...prev.unifiedDecks,
                    [`deck${activeDeckNum}`]: {
                        ...updatedDeck,
                        internalValue: String(internalVal),
                        isManualInternalEdit: false
                    }
                },
                autoDeck: updatedDeck,
                internalValue: String(internalVal),
                isManualInternalEdit: false
            };
        });
    };

    // Calculate bloom skill range based on other members' skills
    // Logic: base% + up to 50% of another random member's max skill
    // For min: use base only (random member could have 0 contribution)
    // For max: base + 50% of highest other member's skill (use bloom max if they have bloom)
    const getBloomSkillRange = (memberKey) => {
        if (!useBloomFes) return null;
        const level = bloomLevels[memberKey];
        if (!level || !BLOOM_LEVELS[level]) return null;
        const [base, maxCap] = BLOOM_LEVELS[level];

        // Get all member skills with their effective values
        const memberSkills = {
            leader: { val: numberOrDefault(skillLeader, 120), bloomLevel: bloomLevels.leader },
            member2: { val: numberOrDefault(skillMember2, 100), bloomLevel: bloomLevels.member2 },
            member3: { val: numberOrDefault(skillMember3, 100), bloomLevel: bloomLevels.member3 },
            member4: { val: numberOrDefault(skillMember4, 100), bloomLevel: bloomLevels.member4 },
            member5: { val: numberOrDefault(skillMember5, 100), bloomLevel: bloomLevels.member5 },
        };

        // Find the highest skill value among OTHER members
        let maxOtherSkill = 0;
        let minOtherSkill = Infinity;

        Object.entries(memberSkills).forEach(([key, data]) => {
            if (key === memberKey) return; // Skip self

            // Get effective skill value (use bloom max if they have bloom awakening)
            let effectiveSkill = data.val;
            if (data.bloomLevel && BLOOM_LEVELS[data.bloomLevel]) {
                effectiveSkill = BLOOM_LEVELS[data.bloomLevel][1]; // Use max value for bloom members
            }

            maxOtherSkill = Math.max(maxOtherSkill, effectiveSkill);
            minOtherSkill = Math.min(minOtherSkill, effectiveSkill);
        });

        // Calculate actual range: base + otherSkill/2
        const minSkill = Math.min(base + Math.floor(minOtherSkill * 0.5), maxCap);
        const maxSkill = Math.min(base + Math.floor(maxOtherSkill * 0.5), maxCap);

        return { min: minSkill, max: maxSkill };
    };

    // Get bloom fes max cap from base skill value (for loaded bloom-fes-original cards)
    // BLOOM_LEVELS: 1→[60,120], 2→[65,130], 3→[70,140], 4→[80,150]
    const getBloomFesMaxCapFromBase = (base) => {
        if (base >= 80) return 150;
        if (base >= 70) return 140;
        if (base >= 65) return 130;
        return 120;
    };

    // Get bloom range for a loaded bloom-fes-original member (not using global useBloomFes)
    const getLoadedBloomFesRange = (memberKey) => {
        if (!currentDeck.loadedBloomFesOriginalMembers?.[memberKey]) return null;

        const skillValues = {
            leader: Number(skillLeader) || 0,
            member2: Number(skillMember2) || 0,
            member3: Number(skillMember3) || 0,
            member4: Number(skillMember4) || 0,
            member5: Number(skillMember5) || 0,
        };

        const baseVal = skillValues[memberKey];
        if (!baseVal) return null;

        const maxCap = getBloomFesMaxCapFromBase(baseVal);

        let minOther = Infinity;
        let maxOther = 0;
        Object.entries(skillValues).forEach(([k, v]) => {
            if (k === memberKey) return;
            minOther = Math.min(minOther, v || 0);
            maxOther = Math.max(maxOther, v || 0);
        });
        if (minOther === Infinity) minOther = 0;

        const minSkill = Math.min(baseVal + Math.floor(minOther * 0.5), maxCap);
        const maxSkill = Math.min(baseVal + Math.floor(maxOther * 0.5), maxCap);
        return { min: minSkill, max: maxSkill };
    };

    // Get bloom range for a loaded VS bloom-fes-original member
    // VS formula: base + 30 per different unit type (max 2 types) → range [base, base+unitBonus]
    const getLoadedVSBloomFesRange = (memberKey) => {
        const vsData = currentDeck.loadedVSBloomFesMembers?.[memberKey];
        if (!vsData) return null;

        const skillVals = {
            leader: Number(skillLeader) || 0,
            member2: Number(skillMember2) || 0,
            member3: Number(skillMember3) || 0,
            member4: Number(skillMember4) || 0,
            member5: Number(skillMember5) || 0,
        };
        const baseVal = skillVals[memberKey];
        if (!baseVal) return null;

        const unitBonus = vsData.unitBonus ?? 0;
        // VS bloom fes: deck composition is known at load time, so unitBonus is fixed
        // Show base + unitBonus as a single determined value (no range uncertainty)
        const fixedVal = Math.min(baseVal + unitBonus, baseVal + 60);
        return { min: fixedVal, max: fixedVal };
    };

    // Helper to get skill range for UI display (either bloom range or loaded fixed value)
    const getEffectiveSkillRange = (memberKey) => {
        const r = getBloomSkillRange(memberKey) || getLoadedBloomFesRange(memberKey) || getLoadedVSBloomFesRange(memberKey);
        if (r) return r;

        if (currentDeck.loadedSkillLevels?.[memberKey]) {
            const skillVals = {
                leader: Number(skillLeader),
                member2: Number(skillMember2),
                member3: Number(skillMember3),
                member4: Number(skillMember4),
                member5: Number(skillMember5),
            };
            const val = skillVals[memberKey] || 0;
            return { min: val, max: val, isLoaded: true };
        }
        return null;
    };

    // Calculate effective value range based on bloom skills
    // Returns { minEffective, maxEffective, minInternalSum, maxInternalSum, leaderMin, leaderMax }
    const getBloomEffectiveValueRange = () => {
        // Get effective skill values for each member (min and max if bloom)
        const getSkillRange = (memberKey, baseValue, defaultVal) => {
            const bloomRange = getBloomSkillRange(memberKey) || getLoadedBloomFesRange(memberKey) || getLoadedVSBloomFesRange(memberKey);
            if (bloomRange) {
                return { min: bloomRange.min, max: bloomRange.max };
            }
            const val = Number(baseValue) || defaultVal;
            return { min: val, max: val };
        };

        const leader = getSkillRange('leader', skillLeader, 120);
        const m2 = getSkillRange('member2', skillMember2, 100);
        const m3 = getSkillRange('member3', skillMember3, 100);
        const m4 = getSkillRange('member4', skillMember4, 100);
        const m5 = getSkillRange('member5', skillMember5, 100);

        // Calculate min and max internal sum
        const minInternalSum = leader.min + m2.min + m3.min + m4.min + m5.min;
        const maxInternalSum = leader.max + m2.max + m3.max + m4.max + m5.max;

        // Calculate effective value: leader + (sum of others) * 0.2
        const minEffective = Math.floor(leader.min + (m2.min + m3.min + m4.min + m5.min) * 0.2);
        const maxEffective = Math.floor(leader.max + (m2.max + m3.max + m4.max + m5.max) * 0.2);

        return {
            minEffective,
            maxEffective,
            minInternalSum,
            maxInternalSum,
            leaderMin: leader.min,
            leaderMax: leader.max,
            hasRange: minEffective !== maxEffective
        };
    };

    // Switch a loaded bloom-fes-original member to manual input mode
    // (removes the range display and clears the SLv dropdown for that member)
    const switchBloomFesToManual = (memberKey) => {
        setFocusedManualSkill(memberKey);
        setSurveyData(prev => {
            const currentDeckData = prev.unifiedDecks?.[`deck${activeDeckNum}`] || {};
            const updatedLoadedBloomFes = { ...(currentDeckData.loadedBloomFesOriginalMembers || {}) };
            delete updatedLoadedBloomFes[memberKey];
            const updatedLoadedVSBloomFes = { ...(currentDeckData.loadedVSBloomFesMembers || {}) };
            delete updatedLoadedVSBloomFes[memberKey];
            const updatedLoadedSkillLevels = { ...(currentDeckData.loadedSkillLevels || {}) };
            delete updatedLoadedSkillLevels[memberKey];
            const updatedDeck = {
                ...currentDeckData,
                loadedBloomFesOriginalMembers: updatedLoadedBloomFes,
                loadedVSBloomFesMembers: updatedLoadedVSBloomFes,
                loadedSkillLevels: updatedLoadedSkillLevels
            };
            const preciseInternalVal = calculateInternalValueFromDeck(updatedDeck);
            const internalVal = Math.floor(preciseInternalVal / 10) * 10;
            return {
                ...prev,
                unifiedDecks: {
                    ...prev.unifiedDecks,
                    [`deck${activeDeckNum}`]: {
                        ...updatedDeck,
                        internalValue: String(internalVal),
                        isManualInternalEdit: false
                    }
                }
            };
        });
    };

    // Reset all loaded friend data for the active deck
    const handleResetLoadedData = () => {
        setSurveyData(prev => {
            const currentDeckData = prev.unifiedDecks?.[`deck${activeDeckNum}`] || {};
            const updatedDeck = {
                ...currentDeckData,
                totalPower: '',
                skillLeader: '',
                skillMember2: '',
                skillMember3: '',
                skillMember4: '',
                skillMember5: '',
                eventBonus: '',
                isManualTotalPowerEdit: false,
                isManualEventBonusEdit: false,
                loadedSkillRanges: undefined,
                loadedSkillLevels: undefined,
                loadedBloomFesOriginalMembers: undefined,
                loadedVSBloomFesMembers: undefined,
                internalValue: '',
                isManualInternalEdit: false
            };
            return {
                ...prev,
                unifiedDecks: {
                    ...prev.unifiedDecks,
                    [`deck${activeDeckNum}`]: updatedDeck
                },
                autoDeck: updatedDeck,
                power: '',
                effi: '',
                internalValue: '',
                isManualInternalEdit: false
            };
        });
    };

    // 불러온 데이터가 한 건이라도 있는지 (loadedSkillRanges 존재 여부)
    const hasLoadedData = !!(currentDeck.loadedSkillRanges && Object.keys(currentDeck.loadedSkillRanges).length > 0);
    const isTotalPowerLoadedControl = hasLoadedData && !!totalPower && !isManualTotalPowerEdit;
    const isEventBonusLoadedControl = hasLoadedData && !!eventBonus && !isManualEventBonusEdit;

    // 현재 파란색으로 표시 중인 항목이 하나라도 있는지 (리셋 버튼 표시 조건)
    const hasAnyVisibleLoaded = hasLoadedData && (
        isTotalPowerLoadedControl ||
        isEventBonusLoadedControl ||
        Object.values(currentDeck.loadedSkillLevels || {}).some(v => v != null) ||
        Object.keys(currentDeck.loadedBloomFesOriginalMembers || {}).length > 0 ||
        Object.keys(currentDeck.loadedVSBloomFesMembers || {}).length > 0
    );
    const hasLoadedSkillButtons = Object.values(currentDeck.loadedSkillLevels || {}).some(v => v != null);
    const updateDeck = (key, value, manual = true) => {
        setSurveyData(prev => {
            const currentDeckData = prev.unifiedDecks?.[`deck${activeDeckNum}`] || {};

            const isSkillUpdate = key.startsWith('skill') || key === 'skillLeader';
            let updatedLoadedSkillLevels = currentDeckData.loadedSkillLevels;

            if (isSkillUpdate && updatedLoadedSkillLevels) {
                const memberKey = key === 'skillLeader' ? 'leader' : key.replace('skill', '').toLowerCase();
                if (currentDeckData[key] !== value && updatedLoadedSkillLevels[memberKey]) {
                    updatedLoadedSkillLevels = { ...updatedLoadedSkillLevels, [memberKey]: null };
                }
            }

            const updatedDeck = {
                ...currentDeckData,
                [key]: value,
                ...(key === 'totalPower' ? { isManualTotalPowerEdit: manual } : {}),
                ...(key === 'eventBonus' ? { isManualEventBonusEdit: manual } : {}),
                ...(updatedLoadedSkillLevels ? { loadedSkillLevels: updatedLoadedSkillLevels } : {})
            };

            // Calculate internal value from skills
            const preciseInternalVal = calculateInternalValueFromDeck(updatedDeck);
            // Floor to 10 for Room Condition
            const internalVal = Math.floor(preciseInternalVal / 10) * 10;



            // If the updated key is one of the skill keys, we should force update the internal value
            // and reset the manual override flag.

            // Wait, we need to respect existing isManualInternalEdit if it's NOT a skill update (e.g. power update)
            // But 'isManualInternalEdit' comes from top scope?
            // Actually, we should check `prev.unifiedDecks[activeDeckKey].isManualInternalEdit`.
            // But let's look at how it was: `isManualInternalEdit ? updatedDeck.internalValue : String(internalVal)`
            // `isManualInternalEdit` is a variable activeDeck's property.

            const prevIsManual = prev.unifiedDecks?.[`deck${activeDeckNum}`]?.isManualInternalEdit || false;
            const effectiveIsManual = isSkillUpdate ? false : prevIsManual;

            // If it's a skill update, we use the calculated internalVal.
            // If it's NOT a skill update, and we were in manual mode, we keep the existing internalValue (from updatedDeck, which copied currentDeckData).
            // If it's NOT a skill update, and we were NOT in manual mode, we use calculated internalVal (which should be same as before if skills didn't change).

            const finalInternalValue = effectiveIsManual ? (updatedDeck.internalValue || String(internalVal)) : String(internalVal);

            return {
                ...prev,
                unifiedDecks: {
                    ...prev.unifiedDecks,
                    [`deck${activeDeckNum}`]: {
                        ...updatedDeck,
                        internalValue: finalInternalValue,
                        isManualInternalEdit: effectiveIsManual
                    }
                },
                autoDeck: updatedDeck,
                // For PowerTab real-time update
                power: String(numberOrDefault(updatedDeck.totalPower, 293231) / 10000),
                effi: String(numberOrDefault(updatedDeck.eventBonus, 250)),
                internalValue: finalInternalValue,
                isManualInternalEdit: effectiveIsManual
            };
        });
    };

    // Sync autoDeck when switching decks
    useEffect(() => {
        if (surveyData.unifiedDecks?.[`deck${activeDeckNum}`]) {
            setSurveyData(prev => {
                const targetDeck = prev.unifiedDecks?.[`deck${activeDeckNum}`];
                if (!targetDeck) return prev;
                const fallbackInternal = calculateInternalValue(targetDeck);
                return {
                    ...prev,
                    activeDeckNum,
                    autoDeck: { ...targetDeck },
                    // PowerTab's normal (non-comparison) result reads these
                    // compatibility fields, so they must switch with autoDeck.
                    power: String(numberOrDefault(targetDeck.totalPower, 293231) / 10000),
                    effi: String(numberOrDefault(targetDeck.eventBonus, 250)),
                    internalValue: targetDeck?.internalValue || (fallbackInternal ? String(fallbackInternal) : ''),
                    isManualInternalEdit: targetDeck?.isManualInternalEdit || false,
                    detailedSkills: targetDeck?.detailedSkills || { encore: '', member1: '', member2: '', member3: '', member4: '' },
                    isDetailedInput: targetDeck?.isDetailedInput || false
                };
            });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeDeckNum]);

    // Wrapped setSurveyData that also updates power/effi/internalValue for PowerTab compatibility
    const wrappedSetSurveyData = (updater) => {
        setSurveyData(prev => {
            const next = typeof updater === 'function' ? updater(prev) : updater;
            const deck = next.unifiedDecks?.[`deck${activeDeckNum}`] || currentDeck;
            const internalVal = calculateInternalValue(deck);

            const activeDeckObjInNext = next.unifiedDecks?.[activeDeckKey];
            const activeDeckObjInPrev = prev.unifiedDecks?.[activeDeckKey];
            const currentDeckData = activeDeckObjInNext || currentDeck;

            // Check if active deck changed (simple reference check)
            if (activeDeckObjInNext === activeDeckObjInPrev && activeDeckObjInPrev) {
                // Active deck unchanged - just sync top-level values
                return {
                    ...next,
                    internalValue: activeDeckObjInNext.internalValue,
                    autoDeck: activeDeckObjInNext,
                    power: String(numberOrDefault(activeDeckObjInNext.totalPower, 293231) / 10000),
                    effi: String(numberOrDefault(activeDeckObjInNext.eventBonus, 250))
                };
            }

            // Determine internal value and manual edit flag
            const internalValueChanged = activeDeckObjInNext?.internalValue !== activeDeckObjInPrev?.internalValue;
            const newIsManualInternalEdit = activeDeckObjInNext?.isManualInternalEdit ??
                (next.isManualInternalEdit ?? isManualInternalEdit);
            const newInternalValue = internalValueChanged && activeDeckObjInNext
                ? activeDeckObjInNext.internalValue
                : (newIsManualInternalEdit ? next.internalValue : String(internalVal));

            return {
                ...next,
                unifiedDecks: {
                    ...next.unifiedDecks,
                    [`deck${activeDeckNum}`]: {
                        ...currentDeckData,
                        internalValue: newInternalValue,
                        isManualInternalEdit: newIsManualInternalEdit,
                        detailedSkills: (next.detailedSkills ?? detailedRoomSkills),
                        isDetailedInput: (next.isDetailedInput ?? showDetailedInput)
                    }
                },
                power: String(numberOrDefault(deck.totalPower, 293231) / 10000),
                effi: String(numberOrDefault(deck.eventBonus, 250)),
                internalValue: newInternalValue,
                autoDeck: deck
            };
        });
    };

    const handleLoadFriendCode = async () => {
        if (!/^\d+$/.test(friendCode.trim())) { setFriendLoadError('숫자로 된 친구코드를 입력해 주세요.'); return; }
        cancelFriendRequest();
        const controller = new AbortController();
        friendRequest.current = controller;
        const active = () => friendRequest.current === controller && !controller.signal.aborted;
        const notify = (message, type) => { if (active()) notifyFriendLoad(message, type, controller.signal); };
        setFriendLoadError('');
        setIsLoadingFriend(true);
        setShowLoadModal(false);

        // Explicitly capture target deck number and key at invocation
        const targetDeckNum = activeDeckNum;
        const targetDeckKey = `deck${targetDeckNum}`;

        if (user && saveFriendCode && !isKorean) {
            updateFriendCode(friendCode, true).catch(console.error);
        }

        try {
            // 인겜정보 불러오기로 저장한 내 카드 스킬 레벨을 자동으로 함께 보냅니다(일본판).
            const skillLevels = isKorean ? null : collectOwnedSkillLevels();
            const onProgress = (stage, id) => {
                if (id !== friendRequest.current) return;
                notify(stage === 'fallback' ? '플레이어 데이터를 불러오는 중… 보조 서버로 재시도하고 있습니다.' : '플레이어 데이터를 불러오는 중…');
            };
            const parsed = await loadDeckFromFriendCode(friendCode.trim(), buildEventOverrideForRequest(), onProgress, {
                skillLevels, signal: controller.signal, requestId: controller,
            });
            if (!active()) return;
            const {
                totalPower: fetchedTotalPower,
                skillValues,
                eventBonus,
                loadedSkillRanges,
                loadedSkillLevels,
                loadedBloomFesOriginalMembers,
                loadedVSBloomFesMembers,
            } = parsed;

            notify('플레이어 데이터를 화면에 반영하는 중…');
            const applyStartedAt = performance.now();
            flushSync(() => {
                if (!active()) return;
                setActiveDeckNum(targetDeckNum);
                setSurveyData(prev => {
                    if (!active()) return prev;
                    const currentDeckData = prev.unifiedDecks?.[targetDeckKey] || {};
                    const updatedDeck = {
                        ...currentDeckData,
                        totalPower: fetchedTotalPower ?? currentDeckData.totalPower,
                        skillLeader: skillValues[0],
                        skillMember2: skillValues[1],
                        skillMember3: skillValues[2],
                        skillMember4: skillValues[3],
                        skillMember5: skillValues[4],
                        eventBonus,
                        isManualTotalPowerEdit: fetchedTotalPower == null ? !!currentDeckData.isManualTotalPowerEdit : false,
                        isManualEventBonusEdit: false,
                        loadedSkillRanges,
                        loadedSkillLevels,
                        loadedBloomFesOriginalMembers,
                        loadedVSBloomFesMembers,
                    };
                    const preciseInternalVal = calculateInternalValueFromDeck(updatedDeck);
                    const internalVal = Math.floor(preciseInternalVal / 10) * 10;
                    return {
                        ...prev,
                        activeDeckNum: targetDeckNum,
                        unifiedDecks: {
                            ...prev.unifiedDecks,
                            [targetDeckKey]: {
                                ...updatedDeck,
                                internalValue: String(internalVal),
                                isManualInternalEdit: false,
                            },
                        },
                        autoDeck: updatedDeck,
                        power: String(numberOrDefault(updatedDeck.totalPower, 293231) / 10000),
                        effi: String(numberOrDefault(updatedDeck.eventBonus, 250)),
                        internalValue: String(internalVal),
                        isManualInternalEdit: false,
                    };
                });
                setIsLoadingFriend(false);
            });
            console.info('[친구코드 불러오기] 화면 반영', `${Math.round(performance.now() - applyStartedAt)}ms`);
            notify(`플레이어 데이터 불러오기 완료 · 덱 ${targetDeckNum}`, 'success');
        } catch (err) {
            if (!active()) return;
            setIsLoadingFriend(false);
            console.error('Failed to load friend data', err);
            notify(describeDeckLoadError(err), 'error');
        } finally {
            if (active()) friendRequest.current = null;
        }
    };


    const autoAttrOption = EVENT_ATTRS.find(attr => attr.key === autoEventOverride.attr) || null;
    const autoUnitOption = autoEventOverride.unit
        ? EVENT_UNITS.find(unit => unit.key === autoEventOverride.unit)
        : (autoEventOverride.isMix ? { key: 'mix', label: '스까' } : null);

    const renderBloomLevelSelect = (memberKey) => (
        useBloomFes ? (
            <CustomSelectDropdown
                value={bloomLevels[memberKey] || 0}
                onChange={(value) => updateBloomLevel(memberKey, Number(value))}
                ariaLabel={t('auto.bloom_fes_awakening')}
                buttonClassName="!h-8 !min-w-[60px] !rounded-md !border-gray-200 !bg-gray-50 !px-6 !text-sm"
                options={[
                    { value: 0, label: t('auto.bloom_level_none') || 'X' },
                    { value: 1, label: t('auto.bloom_level_1') || 'LV.1' },
                    { value: 2, label: t('auto.bloom_level_2') || 'LV.2' },
                    { value: 3, label: t('auto.bloom_level_3') || 'LV.3' },
                    { value: 4, label: t('auto.bloom_level_4') || 'LV.4' },
                ]}
            />
        ) : null
    );

    const renderLoadedSkillLevel = (memberKey) => (
        currentDeck.loadedSkillLevels?.[memberKey] ? (
            <SkillLevelDropdown
                value={currentDeck.loadedSkillLevels[memberKey]}
                onChange={(level) => updateDeckLoadedSkillLevel(memberKey, level)}
            />
        ) : null
    );

    const renderSkillControl = (memberKey, value, deckKey, placeholder) => {
        const range = getEffectiveSkillRange(memberKey);
        if (range) {
            const isLoaded = !!(
                currentDeck.loadedSkillLevels?.[memberKey] ||
                currentDeck.loadedBloomFesOriginalMembers?.[memberKey] ||
                currentDeck.loadedVSBloomFesMembers?.[memberKey]
            );
            const colorClass = isLoaded
                ? 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100';

            return (
                <div
                    className={`${DECK_LOADED_CONTROL_CLASS} ${colorClass}`}
                    onClick={() => isLoaded && switchBloomFesToManual(memberKey)}
                    title={isLoaded ? tx('클릭하여 직접 입력') : undefined}
                >
                    {range.min === range.max ? `${range.min}%` : `${range.min}~${range.max}%`}
                </div>
            );
        }

        return (
            <input
                type="number"
                value={value !== null && value !== undefined ? value : ''}
                onChange={(e) => {
                    let val = e.target.value;
                    if (val !== '' && Number(val) > 160) {
                        val = '160';
                    }
                    updateDeck(deckKey, val === '' ? '' : Number(val));
                }}
                onFocus={(e) => {
                    e.target.select();
                    setFocusedManualSkill(null);
                }}
                className={DECK_INPUT_CLASS}
                placeholder={placeholder}
                autoFocus={focusedManualSkill === memberKey}
            />
        );
    };

    const renderSkillSide = (memberKey) => (
        <>
            {!getEffectiveSkillRange(memberKey) && <span className="text-gray-600">%</span>}
            {renderBloomLevelSelect(memberKey)}
            {renderLoadedSkillLevel(memberKey)}
        </>
    );

    return (
        <div id="deck-tab-content">
            {/* Deck Selector */}
            <div className="flex justify-center gap-2 mb-4 items-center">
                {[1, 2, 3].map(num => (
                    <button
                        key={num}
                        disabled={isLoadingFriend}
                        onClick={() => {
                            setActiveDeckNum(num);
                            // Persist selection
                            setSurveyData(prev => ({ ...prev, activeDeckNum: num }));
                        }}
                        className={`px-4 py-2 text-sm font-medium rounded-full transition-all duration-200 ${activeDeckNum === num
                            ? 'bg-indigo-500 text-white shadow-md'
                            : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                            }`}
                    >
                        {t('deck.deck_label') || '덱'} {num}
                    </button>
                ))}
                {language === 'ko' && (
                    <div className="relative">
                        <button
                            onClick={() => {
                                if (!showLoadModal && getAutoEventOverrideCache()) {
                                    setAutoEventOverride(getAutoEventOverrideCache());
                                }
                                setShowLoadModal(prev => !prev);
                            }}
                            type="button"
                            className={`deck-friend-load-button px-4 py-2 text-sm font-medium rounded-full transition-all duration-200 ${showLoadModal ? 'active' : ''}`}
                        >
                            {t('app.load') || '불러오기'}
                        </button>
                        {showLoadModal && (
                            <div className="absolute top-full right-0 z-50 mt-2 w-64 max-w-[calc(100vw-1rem)] translate-x-4 rounded-lg border border-gray-200 bg-white p-3 shadow-xl md:left-1/2 md:right-auto md:w-64 md:-translate-x-1/2">
                                <div className="mb-2 flex items-center gap-2 whitespace-nowrap">
                                    <span className="text-sm font-bold text-gray-700">친구코드 입력</span>
                                    <span className="text-[10px] font-bold text-red-500">* {isKorean ? '한국' : '일본'} 서버에서만 동작</span>
                                    {!isKorean && <AccountImportButton iconOnly kind="card" onOpen={() => setShowLoadModal(false)} />}
                                </div>
                                {(eventOverride.attr === 'wl' || (!eventOverride.attr && autoEventOverride.attr === 'wl')) && (
                                    <div className="mb-2 text-left text-xs font-bold text-red-500">
                                        * 월드 링크 서폿덱 미반영
                                    </div>
                                )}
                                <div className="mb-2 grid grid-cols-2 gap-2">
                                    <div>
                                        <div className="mb-1 text-left text-xs font-bold text-gray-600">속성</div>
                                        <EventOverrideDropdown
                                            value={eventOverride.attr}
                                            options={EVENT_ATTRS.filter(attr => attr.key !== 'memories')}
                                            assetPath="attributes"
                                            iconOnly
                                            autoOption={autoAttrOption}
                                            onChange={(nextAttr) => setEventOverride(prev => ({ ...prev, attr: nextAttr }))}
                                        />
                                    </div>
                                    <div>
                                        <div className="mb-1 text-left text-xs font-bold text-gray-600">유닛</div>
                                        <EventOverrideDropdown
                                            value={eventOverride.detailOpen ? 'mix' : eventOverride.unit}
                                            options={EVENT_UNITS}
                                            assetPath="units"
                                            iconOnly
                                            extraOptions={[{ key: 'mix', label: '스까' }]}
                                            autoOption={autoUnitOption}
                                            onChange={updateEventUnit}
                                        />
                                    </div>
                                </div>
                                <input
                                    type="text"
                                    value={friendCode}
                                    onChange={e => setFriendCode(e.target.value)}
                                    placeholder="예: 3939393939393939"
                                    className="w-full border border-gray-300 rounded px-2 py-1 mb-2 text-sm focus:outline-none focus:border-blue-500"
                                    style={{ width: '100%' }}
                                />
                                {user && !isKorean && (
                                    <div className="mb-3">
                                        <label className="flex items-center gap-1.5 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={saveFriendCode}
                                                onChange={(e) => {
                                                    const checked = e.target.checked;
                                                    setSaveFriendCode(checked);
                                                    if (!checked) {
                                                        updateFriendCode(null, false).catch(console.error);
                                                    }
                                                }}
                                                className="w-3.5 h-3.5 text-blue-600 rounded border-gray-300 focus:ring-blue-500"
                                            />
                                            <span className="text-xs font-bold text-gray-700">계정에 저장</span>
                                        </label>
                                    </div>
                                )}
                                <div className="mb-3 text-left text-[10px] font-bold text-red-500">
                                    {isKorean
                                        ? '스킬 레벨은 수동 입력해 주세요.'
                                        : t('deck.imported_skill_levels')}
                                </div>
                                {eventOverride.detailOpen && (
                                    <div className="mb-3 rounded-lg border border-gray-200 bg-gray-50 p-2">
                                        <div className="mb-1 text-right text-[10px] font-bold text-gray-400">
                                            {(eventOverride.characterOrder || []).length}/5
                                        </div>
                                        <div className="mb-2 grid grid-cols-7 gap-1">
                                            {[...Array(26)].map((_, idx) => {
                                                const charId = idx + 1;
                                                const charData = getCharData(charId);
                                                const selected = !!eventOverride.characters?.[charId];
                                                return (
                                                    <button
                                                        key={charId}
                                                        type="button"
                                                        onClick={() => toggleEventCharacter(charId)}
                                                        className={`h-8 w-8 overflow-hidden rounded-full border transition-all ${selected ? 'ring-2 ring-indigo-500 ring-offset-1 scale-105' : 'border-gray-200 opacity-70'}`}
                                                        title={getCharName(charId)}
                                                    >
                                                        <img
                                                            src={`${process.env.PUBLIC_URL}/assets/characters/${String(charId).padStart(2, '0')}.webp`}
                                                            alt={getCharName(charId)}
                                                            className="h-full w-full object-cover"
                                                            onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                                        />
                                                        {!charData && <span className="text-[10px]">{charId}</span>}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                        {VS_CHAR_IDS.some(charId => eventOverride.characters?.[charId]) && (
                                            <div className="space-y-1">
                                                {VS_CHAR_IDS.filter(charId => eventOverride.characters?.[charId]).map(charId => (
                                                    <div key={charId} className="flex items-center gap-1">
                                                        <span className="w-10 text-left text-[10px] font-bold text-gray-500">{getCharName(charId)}</span>
                                                        <div className="flex flex-wrap gap-1">
                                                            {EVENT_UNITS.map(unit => (
                                                                <button
                                                                    key={unit.key}
                                                                    type="button"
                                                                    onClick={() => updateVsEventUnit(charId, unit.key)}
                                                                    className={`h-6 w-7 rounded border bg-white p-0.5 ${eventOverride.characters?.[charId] === unit.key ? 'ring-2 ring-indigo-500' : 'border-gray-200'}`}
                                                                    title={unit.label}
                                                                >
                                                                    <img src={`${process.env.PUBLIC_URL}/assets/event/units/${unit.file}`} alt={unit.label} className="h-full w-full object-contain" />
                                                                </button>
                                                            ))}
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}
                                {friendLoadError && <p role="alert" className="mb-2 text-xs text-red-600 whitespace-pre-wrap">{friendLoadError}</p>}
                                <button
                                    type="button"
                                    onClick={handleLoadFriendCode}
                                    className="w-full bg-blue-500 text-white rounded py-1.5 text-sm font-medium hover:bg-blue-600 disabled:opacity-50"
                                >
                                    {t('app.load') || '불러오기'}
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Shared Input Section */}
            <DeckInputSection className={hasLoadedSkillButtons ? 'deck-input-loaded-skills' : ''}>
                <DeckInputRow label={t('auto.total_power')}>
                    {isTotalPowerLoadedControl ? (
                        <div
                            className={`${DECK_LOADED_CONTROL_CLASS} bg-indigo-50 text-indigo-700 hover:bg-indigo-100`}
                            onClick={() => { setFocusedLoadedField('totalPower'); updateDeck('totalPower', ''); }}
                            title={tx('클릭하여 직접 입력')}
                        >
                            {totalPower}
                        </div>
                    ) : (
                        <input
                            type="number"
                            value={totalPower !== null && totalPower !== undefined ? totalPower : ''}
                            onChange={(e) => {
                                let val = e.target.value;
                                if (val !== '' && Number(val) > 550000) {
                                    val = '550000';
                                }
                                updateDeck('totalPower', val === '' ? '' : Number(val));
                            }}
                            onBlur={(e) => {
                                const valStr = e.target.value;
                                if (valStr === '') return;
                                const val = Number(valStr);
                                if (val > 0 && val <= 55) {
                                    updateDeck('totalPower', val * 10000);
                                } else if (val >= 100 && val <= 550) {
                                    updateDeck('totalPower', val * 1000);
                                } else if (val >= 1000 && val <= 5500) {
                                    updateDeck('totalPower', val * 100);
                                } else if (val >= 10000 && val <= 55000) {
                                    updateDeck('totalPower', val * 10);
                                }
                            }}
                            placeholder="293231"
                            onFocus={(e) => e.target.select()}
                            className={DECK_INPUT_CLASS}
                            autoFocus={focusedLoadedField === 'totalPower'}
                        />
                    )}
                </DeckInputRow>

                <DeckInputHeader
                    label={t('auto.member_skills')}
                    extraHeader={useBloomFes ? (t('auto.bloom_skill') || '블룸각전') : null}
                />

                <DeckInputRow
                    label={t('auto.leader')}
                    side={renderSkillSide('leader')}
                >
                    {renderSkillControl('leader', skillLeader, 'skillLeader', '120')}
                </DeckInputRow>

                {[
                    { label: t('auto.member_2'), val: skillMember2, key: 'skillMember2', bloomKey: 'member2' },
                    { label: t('auto.member_3'), val: skillMember3, key: 'skillMember3', bloomKey: 'member3' },
                    { label: t('auto.member_4'), val: skillMember4, key: 'skillMember4', bloomKey: 'member4' },
                    { label: t('auto.member_5'), val: skillMember5, key: 'skillMember5', bloomKey: 'member5' },
                ].map((m, i) => (
                    <DeckInputRow
                        key={i}
                        label={m.label}
                        side={renderSkillSide(m.bloomKey)}
                    >
                        {renderSkillControl(m.bloomKey, m.val, m.key, '100')}
                    </DeckInputRow>
                ))}

                <DeckInputRow
                    label={t('auto.event_bonus')}
                    side={
                        <div className="flex items-center gap-1.5">
                            {!isEventBonusLoadedControl && <span className="text-gray-600">%</span>}
                            <div className="flex flex-col items-start gap-1">
                                <button
                                    type="button"
                                    onClick={() => setShowRecommendation(true)}
                                    className="deck-simulator-open-button inline-flex items-center justify-center h-5 px-2 rounded-full transition-colors text-[10px] font-bold"
                                >
                                    {t('support.recommend_deck')}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setShowEventBonusCalc(true)}
                                    className="deck-simulator-open-button inline-flex items-center justify-center h-5 px-2 rounded-full transition-colors text-[10px] font-bold"
                                    title={t('support.deck_simulator') || '덱 시뮬레이터'}
                                >
                                    {t('support.deck_sim_btn') || '덱시뮬'}
                                </button>
                            </div>
                        </div>
                    }
                >
                    {isEventBonusLoadedControl ? (
                        <div
                            className={`${DECK_LOADED_CONTROL_CLASS} bg-indigo-50 text-indigo-700 hover:bg-indigo-100`}
                            onClick={() => { setFocusedLoadedField('eventBonus'); updateDeck('eventBonus', eventBonus); }}
                            title={tx('클릭하여 직접 입력')}
                        >
                            {eventBonus}<span className="text-xs ml-0.5">%</span>
                        </div>
                    ) : (
                        <input
                            type="number"
                            value={eventBonus !== null && eventBonus !== undefined ? eventBonus : ''}
                            onChange={(e) => {
                                const val = e.target.value;
                                updateDeck('eventBonus', val === '' ? '' : Number(val));
                            }}
                            placeholder="250"
                            onFocus={(e) => e.target.select()}
                            className={DECK_INPUT_CLASS}
                            autoFocus={focusedLoadedField === 'eventBonus'}
                        />
                    )}
                </DeckInputRow>

                <div className="deck-input-actions">
                    <div className="flex items-center justify-center gap-3">
                        <div className="flex items-center gap-1.5">
                            <span className={`text-xs font-medium transition-colors duration-200 ${useBloomFes ? 'text-indigo-600' : 'text-gray-400'}`}>
                                {t('auto.bloom_fes_awakening') || '블룸페스 각전'}
                            </span>
                            <button
                                role="switch"
                                aria-checked={useBloomFes}
                                onClick={() => updateUseBloomFes(!useBloomFes)}
                                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:ring-offset-1 ${useBloomFes
                                    ? 'bg-gradient-to-r from-indigo-500 to-purple-500'
                                    : 'bg-gray-200'
                                    }`}
                            >
                                <span
                                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-md ring-0 transition-transform duration-200 ease-in-out ${useBloomFes ? 'translate-x-4' : 'translate-x-0'
                                        }`}
                                />
                            </button>
                        </div>
                        {hasAnyVisibleLoaded && (
                            <button
                                onClick={handleResetLoadedData}
                                title={tx('불러온 값 초기화')}
                                className="deck-loaded-reset-button flex items-center justify-center w-6 h-6 rounded-full bg-red-100 hover:bg-red-200 text-red-500 hover:text-red-600 transition-all duration-150 shadow-sm hover:shadow"
                            >
                                <svg
                                    xmlns="http://www.w3.org/2000/svg"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2.5"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    className="w-3.5 h-3.5"
                                >
                                    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                                    <path d="M3 3v5h5" />
                                </svg>
                            </button>
                        )}
                    </div>
                </div>
            </DeckInputSection>

            {/* Result View Selector */}
            <div className="flex justify-center gap-2 mb-2 mt-1">
                {[
                    { key: 'power', label: t('deck.power') || '이벤포', urlPath: 'ep' },
                    { key: 'auto', label: t('deck.auto') || '오토', urlPath: 'auto' }
                ].map(view => (
                    <button
                        key={view.key}
                        onClick={() => {
                            const scrollY = window.scrollY;
                            setActiveResultView(view.key);
                            // Update URL without scroll reset
                            navigate(`/event/${view.urlPath}`, { replace: true, preventScrollReset: true });
                            // Restore scroll position after DOM fully updates (double rAF)
                            scheduleScrollRestore(scrollY);
                        }}
                        className={`px-4 py-2 text-sm font-medium rounded-full transition-all duration-200 ${activeResultView === view.key
                            ? 'bg-indigo-500 text-white shadow-md'
                            : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                            }`}
                    >
                        {view.label}
                    </button>
                ))}
            </div>

            {/* Internal Value Input for Power view (hidden in VS mode) */}
            {activeResultView === 'power' && !surveyData.isComparisonMode && (() => {
                const bloomRange = getBloomEffectiveValueRange();
                return (
                    <div className="flex flex-col items-center mb-4 mt-2">
                        <div className="flex flex-col items-center gap-1 mb-2">
                            <div className="flex items-center gap-4 text-base font-medium">
                                <div>
                                    <span className="text-gray-500">{t('deck.my_internal_value')}: </span>
                                    <span className="text-blue-600 font-bold">
                                        {bloomRange.hasRange
                                            ? `${bloomRange.minEffective}~${bloomRange.maxEffective}%`
                                            : `${bloomRange.minEffective}%`
                                        }
                                    </span>
                                </div>
                                <div>
                                    <span className="text-gray-500">{t('internal.internal_sum')}: </span>
                                    <span className="text-blue-600 font-bold">
                                        {bloomRange.leaderMin}/{bloomRange.minInternalSum}
                                    </span>
                                </div>
                            </div>
                            <div className="text-[10px] text-gray-400">
                                ({t('deck.formula_explanation')})
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="text-sm font-medium text-gray-600">{t('power.internal_value') || '방 실효치'}</span>
                            <input
                                type="number"
                                value={manualInternalValue}
                                onChange={(e) => {
                                    const newVal = e.target.value;
                                    setManualInternalValue(newVal);
                                    // Update surveyData
                                    setSurveyData(prev => {
                                        const update = { ...prev };

                                        // In DeckTab, this input always refers to the active deck.
                                        // The instruction about `isComparisonMode` and `deck1` seems to be for PowerTab.js.
                                        // For DeckTab, we always update the active deck and the top-level internalValue.
                                        update.unifiedDecks = {
                                            ...prev.unifiedDecks,
                                            [activeDeckKey]: {
                                                ...prev.unifiedDecks?.[activeDeckKey],
                                                internalValue: newVal,
                                                isManualInternalEdit: true
                                            }
                                        };
                                        update.internalValue = newVal;
                                        update.isManualInternalEdit = true;

                                        return update;
                                    });
                                }}
                                onFocus={(e) => e.target.select()}
                                className={`w-20 text-center border rounded px-2 py-1 text-sm font-bold ${isManualInternalEdit ? 'text-blue-600 border-blue-300' : 'text-gray-700 border-gray-300'
                                    }`}
                                placeholder={String(calculateInternalValue(getActiveDeck()))}
                            />
                            <span className="text-sm text-gray-500">%</span>
                        </div>
                    </div>
                )
            })()}

            <div className="deck-results-container">
                <Suspense fallback={<ResultTabFallback />}>
                    {mountedResultViews.auto && (
                        <div style={{ display: activeResultView === 'auto' ? 'block' : 'none' }}>
                            <AutoTab
                                isActive={activeResultView === 'auto'}
                                surveyData={surveyData}
                                setSurveyData={wrappedSetSurveyData}
                                hideInputs={true}
                            />
                        </div>
                    )}

                    {mountedResultViews.power && (
                        <div style={{ display: activeResultView === 'power' ? 'block' : 'none' }}>
                            <PowerTab
                                isActive={activeResultView === 'power'}
                                surveyData={surveyData}
                                setSurveyData={wrappedSetSurveyData}
                                hideInputs={true}
                            />
                        </div>
                    )}
                </Suspense>
            </div>
            {showEventBonusCalc && (
                <EventBonusCalculatorModal
                    isOpen={showEventBonusCalc}
                    onClose={() => setShowEventBonusCalc(false)}
                    onApply={(totalBonus, calculatedTotalPower) => {
                        if (calculatedTotalPower !== null && calculatedTotalPower !== undefined) {
                            updateDeck('totalPower', Math.round(calculatedTotalPower), false);
                        }
                        updateDeck('eventBonus', Number(totalBonus.toFixed(1)), false);
                        setShowEventBonusCalc(false);
                    }}
                    onLoadSkill={(slots, charRankMap) => {
                        if (slots && slots.length === 5) {
                            const nextSkillLevels = {};
                            const nextSkillRanges = {};
                            const skillValues = [];

                            const keys = ['leader', 'member2', 'member3', 'member4', 'member5'];
                            const computedSkills = calculateSlotSkillValues(slots, charRankMap);

                            slots.forEach((slot, index) => {
                                const key = keys[index];
                                const slv = Number(slot.skillLevel) || 1;
                                nextSkillLevels[key] = slv;

                                const { ranges, skillValue } = computedSkills[index];
                                nextSkillRanges[key] = ranges;
                                skillValues.push(skillValue);
                            });

                            setSurveyData(prev => {
                                const currentDeckData = prev.unifiedDecks?.[`deck${activeDeckNum}`] || {};
                                return {
                                    ...prev,
                                    unifiedDecks: {
                                        ...prev.unifiedDecks,
                                        [`deck${activeDeckNum}`]: {
                                            ...currentDeckData,
                                            skillLeader: skillValues[0],
                                            skillMember2: skillValues[1],
                                            skillMember3: skillValues[2],
                                            skillMember4: skillValues[3],
                                            skillMember5: skillValues[4],
                                            loadedSkillLevels: nextSkillLevels,
                                            loadedSkillRanges: nextSkillRanges,
                                            loadedBloomFesOriginalMembers: {},
                                            loadedVSBloomFesMembers: {},
                                            useBloomFes: false,
                                        }
                                    }
                                };
                            });
                        }
                    }}
                />
            )}
            {showRecommendation && <Suspense fallback={<p role="status">{t('support.recommend_loading')}</p>}>
                <StandaloneRecommendation onClose={() => setShowRecommendation(false)}
                    onApply={values => {
                        setSurveyData(previous => {
                            const key = `deck${activeDeckNum}`;
                            const updated = { ...previous.unifiedDecks?.[key], ...values };
                            return { ...previous, unifiedDecks: { ...previous.unifiedDecks, [key]: updated }, autoDeck: updated,
                                power: String(values.totalPower / 10000), effi: String(values.eventBonus),
                                internalValue: values.internalValue, isManualInternalEdit: false };
                        });
                        setShowRecommendation(false);
                    }} />
            </Suspense>}
        </div>
    );
}

export default DeckTab;
