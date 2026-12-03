import React, { useState, useEffect, useEffectEvent, useId, useMemo, useRef } from 'react';
import { calculateScoreRange } from '../utils/calculator';
import { buildMusicMetaLookup, getSongOptions, getSongUnitsById, getMusicMetas, normalizeSearchText } from '../utils/dataLoader';
import { LiveType, EventCalculator, EventType } from 'sekai-calculator';
import { useTranslation } from '../contexts/LanguageContext';
import { getAutoEventPointMultiplier, getEventPointMultiplier } from '../utils/autoEnergy';
import { isAutoSongExcluded, keepBestAutoSongPerWholeSecond } from '../utils/autoSongSelection';
import { readStorageItem, writeStorageItem } from '../utils/safeStorage';
import { useUiText } from '../utils/uiText';
import CustomSelectDropdown from './common/CustomSelectDropdown';
import CardFilterBar from './eventDeck/common/CardFilterBar';
import { areaLabel, unitLogoByKey } from './eventDeck/metadata';

// 솔로 시속 전용: 곡 길이에 더하는 로딩·결과 화면 시간(초).
const SOLO_PLAY_EXTRA_SECONDS = 27;
// 예전 기본값(17)이 저장된 경우 새 기본값으로 바꾼다.
const SOLO_PLAY_EXTRA_SECONDS_LEGACY_DEFAULT = '17';
const SOLO_PLAY_EXTRA_SECONDS_MAX = 600;
const SOLO_PLAY_EXTRA_STORAGE_KEY = 'soloPlayExtraSeconds';
const DECK_REFRESH_DELAY_MS = 3000;

// 솔로 표에서 최고 난이도 행과 별도로 한 번 더 보여줄 채보 (Sage NORMAL, 로앤파 HARD).
const SOLO_PINNED_CHARTS = [
    { songId: 448, difficulty: 'normal' },
    { songId: 226, difficulty: 'hard' },
];

// 멀티·솔로 표의 최대 플레이 레벨(비우면 제한 없음).
const MAX_LEVEL_STORAGE_KEY = 'allSongsMaxLevel';
const MIN_LEVEL_OPTION = 15;
const MAX_LEVEL_OPTION = 34;
const MAX_LEVEL_OPTIONS = [
    { value: '', label: '-' },
    ...Array.from({ length: MAX_LEVEL_OPTION - MIN_LEVEL_OPTION + 1 }, (_, index) => {
        const level = MAX_LEVEL_OPTION - index;
        return { value: level, label: String(level) };
    }),
];

const normalizeMaxLevel = (value) => {
    if (value === '' || value === null || value === undefined) return null;
    const parsed = Math.floor(Number(value));
    if (!Number.isFinite(parsed) || parsed <= 0) return null;
    return Math.min(MAX_LEVEL_OPTION, Math.max(MIN_LEVEL_OPTION, parsed));
};

const normalizeSoloPlayExtraSeconds = (value) => {
    if (value === '' || value === null || value === undefined) return SOLO_PLAY_EXTRA_SECONDS;
    const parsed = Math.floor(Number(value));
    if (!Number.isFinite(parsed) || parsed < 0) return SOLO_PLAY_EXTRA_SECONDS;
    return Math.min(SOLO_PLAY_EXTRA_SECONDS_MAX, parsed);
};
const DIFFICULTY_COLORS = {
    master: { backgroundColor: '#cc33ff', color: '#FFFFFF' },
    append: { background: 'linear-gradient(to bottom right, #ad92fd, #fe7bde)', color: '#FFFFFF' },
    expert: { backgroundColor: '#ff4477', color: '#FFFFFF' },
    hard: { backgroundColor: '#ffcc00', color: '#FFFFFF' },
    normal: { backgroundColor: '#33ccff', color: '#FFFFFF' },
    easy: { backgroundColor: '#13d675', color: '#FFFFFF' },
    best: { backgroundColor: '#9ca3af', color: '#FFFFFF' } // Gray for Best
};

const DIFFICULTY_LABELS = {
    master: 'MAS',
    append: 'APD',
    expert: 'EX',
    hard: 'HRD',
    normal: 'NRM',
    easy: 'EASY',
    best: '난이도 설정'
};


const UNIT_COLORS = {
    'L/n': '#4455dd',       // Leo/need
    'MMJ': '#88dd44',                   // MORE MORE JUMP!
    'VBS': '#ee1166',                 // Vivid BAD SQUAD
    'WxS': '#ff9900',             // Wonderlands×Showtime
    'N25': '#884499',         // 25-ji, Nightcord de.                // VIRTUAL SINGER
    'Oth': '#333333',
    'none': '#999999',                   // Other/Instrumental
};

const SONG_UNIT_KEYS = {
    'L/n': 'leoneed',
    MMJ: 'mmj',
    VBS: 'vbs',
    WxS: 'wxs',
    N25: 'niigo',
    VS: 'vs',
};
const SONG_UNIT_FILTER_OPTIONS = {
    UNITS: [
        ...Object.entries(SONG_UNIT_KEYS).map(([value, key]) => ({
            value, label: key === 'vs' ? '버추얼 싱어' : areaLabel(`unit:${key}`), logo: unitLogoByKey[key],
        })),
        { value: 'Oth', label: '기타' },
    ],
};

const getAverageEventPoint = (minEP, maxEP) => Math.round((minEP + maxEP) / 2);

const AllSongsTable = ({
    isVisible: isOpen,
    isActive = true,
    language,
    power,
    effi,
    skills,
    maxSkills,
    isAutoMode = false,
    // 솔로 라이브 기준(멀티와 같은 5불, 솔로 기본점·스킬 계수·EP 공식)으로 계산한다.
    isSoloMode = false,
    energyUsed = 1,
    skillPush = false,
}) => {
    const isVisible = isOpen && isActive;
    const { t } = useTranslation();
    const tx = useUiText();
    const [results, setResults] = useState([]);
    const [isCalculating, setIsCalculating] = useState(false);
    const [expandedRow, setExpandedRow] = useState(null);
    const [currentPage, setCurrentPage] = useState(1);
    const resultsBeforePause = useRef(null);
    const [usedParams, setUsedParams] = useState(null);
    const parsedPower = parseFloat(power);
    const basePower = Number.isNaN(parsedPower) ? 255000 : parsedPower;
    const finalPower = basePower > 0 && basePower < 1000 ? basePower * 10000 : basePower;
    const parsedEffi = parseFloat(effi);
    const finalEffi = Number.isNaN(parsedEffi) ? 250 : parsedEffi;
    const liveType = isAutoMode ? LiveType.AUTO : isSoloMode ? LiveType.SOLO : LiveType.MULTI;
    const deckKey = JSON.stringify([finalPower, finalEffi, skills, maxSkills]);
    const [appliedDeck, setAppliedDeck] = useState(null);
    const needsInitialDeck = appliedDeck?.liveType !== liveType;
    const calculationDeckKey = needsInitialDeck ? deckKey : appliedDeck.deckKey;
    const deckChangePending = calculationDeckKey !== deckKey;
    const [targetDifficulty, setTargetDifficulty] = useState('best'); // 'best', 'easy', ...
    const [sortOrder, setSortOrder] = useState('desc'); // 'desc' or 'asc'
    const [sortKey, setSortKey] = useState('maxEP'); // 'maxEP' or 'length'
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [isSearchOpen, setIsSearchOpen] = useState(false);
    const [hideInefficientSongs, setHideInefficientSongs] = useState(true);
    const [isEfficiencyFilterPaused, setIsEfficiencyFilterPaused] = useState(false);
    const isEfficiencyOrder = hideInefficientSongs && !isEfficiencyFilterPaused;
    const efficiencyNoteId = useId();
    const [soloPlayExtraSeconds, setSoloPlayExtraSeconds] = useState(
        () => {
            const stored = readStorageItem(SOLO_PLAY_EXTRA_STORAGE_KEY);
            if (stored === null || stored === undefined || stored === SOLO_PLAY_EXTRA_SECONDS_LEGACY_DEFAULT) {
                return String(SOLO_PLAY_EXTRA_SECONDS);
            }
            return stored;
        },
    );
    const normalizedSoloPlayExtraSeconds = normalizeSoloPlayExtraSeconds(soloPlayExtraSeconds);
    const [selectedMaxLevel, setSelectedMaxLevel] = useState(() => normalizeMaxLevel(readStorageItem(MAX_LEVEL_STORAGE_KEY)));
    // 오토 표는 레벨 제한과 무관하다.
    const maxLevel = isAutoMode ? null : selectedMaxLevel;

    useEffect(() => {
        if (isAutoMode) return;
        writeStorageItem(MAX_LEVEL_STORAGE_KEY, maxLevel === null ? '' : String(maxLevel));
    }, [isAutoMode, maxLevel]);

    useEffect(() => {
        writeStorageItem(SOLO_PLAY_EXTRA_STORAGE_KEY, String(normalizedSoloPlayExtraSeconds));
    }, [normalizedSoloPlayExtraSeconds]);
    const [show3DOnly, setShow3DOnly] = useState(false);
    const [selectedUnits, setSelectedUnits] = useState([]);
    const [songUnitsById, setSongUnitsById] = useState(null);
    useEffect(() => {
        if (!isVisible || songUnitsById) return;
        let cancelled = false;
        getSongUnitsById().then(units => {
            if (!cancelled) setSongUnitsById(units);
        });
        return () => { cancelled = true; };
    }, [isVisible, songUnitsById]);
    const [songOptions, setSongOptions] = useState([]);
    const [musicMetas, setMusicMetas] = useState([]);
    const musicMetaLookup = useMemo(() => buildMusicMetaLookup(musicMetas), [musicMetas]);
    const normalizedSearchQuery = useMemo(() => normalizeSearchText(searchQuery), [searchQuery]);

    const itemsPerPage = 10;

    // Load the full song/meta dataset only when the all-songs table is opened.
    useEffect(() => {
        if (!isVisible || (songOptions.length > 0 && musicMetas.length > 0)) return undefined;

        let cancelled = false;
        const loadData = async () => {
            const [songs, metas] = await Promise.all([getSongOptions(), getMusicMetas()]);
            if (!cancelled) {
                setSongOptions(songs);
                setMusicMetas(metas);
            }
        };
        loadData();

        return () => {
            cancelled = true;
        };
    }, [isVisible, songOptions.length, musicMetas.length]);

    useEffect(() => {
        if (!isVisible) {
            setAppliedDeck(null);
            return;
        }
        if (needsInitialDeck) {
            setAppliedDeck({ liveType, deckKey });
            return;
        }
        if (!deckChangePending) return;

        const timer = window.setTimeout(() => setAppliedDeck({ liveType, deckKey }), DECK_REFRESH_DELAY_MS);
        return () => window.clearTimeout(timer);
    }, [isVisible, liveType, deckKey, needsInitialDeck, deckChangePending]);

    // Reset pagination when search query changes
    useEffect(() => {
        setCurrentPage(1);
    }, [searchQuery, show3DOnly]);

    // 시속순은 솔로 표에만 있으므로 멀티로 바꾸면 기본 정렬로 돌린다.
    useEffect(() => {
        if (!isSoloMode && sortKey === 'hourlyEP') setSortKey('maxEP');
    }, [isSoloMode, sortKey]);

    // 솔로 시속은 추가시간만 바뀌어도 재계산 없이 다시 매긴다.
    const soloHourlyResults = useMemo(() => {
        if (!isSoloMode) return results;
        const withHourly = results.map(result => {
            const playSeconds = Math.floor(Number(result.autoDurationSeconds) || Number(result.length) || 0)
                + normalizedSoloPlayExtraSeconds;
            const playsPerHour = playSeconds > 0 ? 3600 / playSeconds : 0;
            return {
                ...result,
                soloPlaySeconds: playSeconds,
                soloPlaysPerHour: playsPerHour,
                soloHourlyEP: Math.floor(result.maxEP * playsPerHour),
            };
        });
        if (sortKey === 'hourlyEP') {
            withHourly.sort((a, b) => (sortOrder === 'desc'
                ? b.soloHourlyEP - a.soloHourlyEP
                : a.soloHourlyEP - b.soloHourlyEP));
        }
        return withHourly;
    }, [results, isSoloMode, normalizedSoloPlayExtraSeconds, sortKey, sortOrder]);

    const filteredResults = useMemo(() => {
        let finalResults = soloHourlyResults;

        if (normalizedSearchQuery) {
            finalResults = finalResults.filter(row => (row.searchText || '').includes(normalizedSearchQuery));
        }

        if (show3DOnly) {
            finalResults = finalResults.filter(row => row.mv === 3);
        }

        if (selectedUnits.length) {
            finalResults = finalResults.filter(row => {
                const units = songUnitsById?.get(Number(row.id));
                if (units) return units.some(unit => selectedUnits.includes(unit));
                return selectedUnits.includes(Object.hasOwn(SONG_UNIT_KEYS, row.unit) ? row.unit : 'Oth');
            });
        }

        if (isAutoMode && isEfficiencyOrder) {
            // 같은 정수 초에 속하는 곡을 하나로 줄이는 것은
            // "비효율곡 가리기"가 켜진 전곡 점수표에만 적용한다.
            finalResults = keepBestAutoSongPerWholeSecond(finalResults, {
                getDuration: result => result.autoDurationSeconds,
                getScore: result => result.averageEP,
            });

            // Auto efficiency is based on the midpoint of the calculated EP range.
            const efficiencySorted = [...finalResults].sort((a, b) => {
                if (b.averageEP !== a.averageEP) return b.averageEP - a.averageEP;
                return (a.length || Infinity) - (b.length || Infinity);
            });

            const topEfficiencyLimit = [];
            let currentMinLength = Infinity;

            for (const song of efficiencySorted) {
                // If this song is at least as fast (or faster) than anything we've seen before, keep it
                const sLen = song.length || Infinity;
                if (sLen <= currentMinLength) {
                    topEfficiencyLimit.push(song);
                    currentMinLength = sLen; // Update the min length threshold
                }
            }

            // Re-apply the current sorting requested by the user.
            topEfficiencyLimit.sort((a, b) => {
                if (sortKey === 'release_date') {
                    const dateA = a.release_date ? new Date(a.release_date).getTime() : 0;
                    const dateB = b.release_date ? new Date(b.release_date).getTime() : 0;
                    if (sortOrder === 'desc') return dateB - dateA;
                    return dateA - dateB;
                }

                if (sortKey === 'rank') {
                    const rankToNum = { 'S': 5, 'A': 4, 'B': 3, 'C': 2, 'D': 1 };
                    const rankA = rankToNum[a.minRank] || -1;
                    const rankB = rankToNum[b.minRank] || -1;

                    if (rankA !== rankB) {
                        return sortOrder === 'desc' ? rankB - rankA : rankA - rankB;
                    }
                    return sortOrder === 'desc' ? b.rankGap - a.rankGap : a.rankGap - b.rankGap;
                }

                let valA = sortKey === 'length' ? (a.length || Infinity) : a.averageEP;
                let valB = sortKey === 'length' ? (b.length || Infinity) : b.averageEP;

                if (sortOrder === 'desc') return valB - valA;
                return valA - valB;
            });

            return topEfficiencyLimit;
        }

        return finalResults;
    }, [soloHourlyResults, normalizedSearchQuery, show3DOnly, selectedUnits, songUnitsById, isEfficiencyOrder, isAutoMode, sortKey, sortOrder]);

    // Difficulty and sorting only select rows. Reuse chart scores until a calculation input changes.
    const chartsBySong = useMemo(() => new Map(), [songOptions, musicMetaLookup, calculationDeckKey, liveType, energyUsed, skillPush, maxLevel]);
    const calculateAll = useEffectEvent((deckInput) => {
        const [totalPower, eventBonus, skills, maxSkills] = JSON.parse(deckInput);
        // Multi/Solo keep the existing 5-energy basis; Auto follows the selected energy.
        const fireMultiplier = isAutoMode
            ? getAutoEventPointMultiplier(energyUsed)
            : getEventPointMultiplier(5);

        const calculatedResults = [];
        const allDiffsToCheck = ['easy', 'normal', 'hard', 'expert', 'master', 'append'];

        // 단일 난이도 결과 계산 헬퍼
        const calcDiffResult = (song, diff) => {
            // 레벨을 모르는 채보는 걸러내지 않는다.
            const chartLevel = Number(song.levels?.[diff]);
            if (maxLevel !== null && Number.isFinite(chartLevel) && chartLevel > maxLevel) return null;
            const meta = musicMetaLookup.get(`${Number(song.id)}:${diff}`);
            if (!meta) return null;
            try {
                const input = {
                    songId: song.id,
                    difficulty: diff,
                    totalPower,
                    skillLeader: skills[0],
                    skillMember2: skills[1],
                    skillMember3: skills[2],
                    skillMember4: skills[3],
                    skillMember5: skills[4],
                    maxSkills,
                    musicMeta: meta,
                    skillPush,
                };
                const range = calculateScoreRange(input, liveType);
                if (!range) return null;
                const minEP = EventCalculator.getEventPoint(
                    liveType, EventType.MARATHON, range.min, meta.event_rate, eventBonus, fireMultiplier
                );
                const maxEP = EventCalculator.getEventPoint(
                    liveType, EventType.MARATHON, range.max, meta.event_rate, eventBonus, fireMultiplier
                );
                const averageEP = getAverageEventPoint(minEP, maxEP);
                let minRank = null;
                let rankGap = 0;
                if (isAutoMode) {
                    const expertLevel = (song.levels && song.levels['expert']) || 24;
                    const sRank = 1040000 + 5200 * (expertLevel - 5);
                    const aRank = 840000 + 4200 * (expertLevel - 5);
                    const bRank = 400000 + 2000 * (expertLevel - 5);
                    const cRank = 20000 + 100 * (expertLevel - 5);
                    let currentCutoff = 0;
                    if (range.min >= sRank) { minRank = 'S'; currentCutoff = sRank; }
                    else if (range.min >= aRank) { minRank = 'A'; currentCutoff = aRank; }
                    else if (range.min >= bRank) { minRank = 'B'; currentCutoff = bRank; }
                    else if (range.min >= cRank) { minRank = 'C'; currentCutoff = cRank; }
                    else { minRank = 'D'; currentCutoff = 0; }
                    rankGap = range.min - currentCutoff;
                }
                return {
                    difficulty: diff,
                    musicTime: Number(meta.music_time) || Number(song.length) || 0,
                    minEP, maxEP, averageEP, range, minRank, rankGap
                };
            } catch (e) {
                return null;
            }
        };

        const compareCharts = (a, b) => {
            const pointA = isAutoMode ? a.averageEP : a.maxEP;
            const pointB = isAutoMode ? b.averageEP : b.maxEP;
            if (pointB !== pointA) return pointB - pointA;
            return b.minEP - a.minEP;
        };

        songOptions.forEach(song => {
            if (isAutoMode && isAutoSongExcluded(song)) return;

            let allDiffResults = chartsBySong.get(song);
            if (!allDiffResults) {
                // If the selected chart is unavailable, skip the whole song as before.
                const single = targetDifficulty !== 'best' && calcDiffResult(song, targetDifficulty);
                if (targetDifficulty !== 'best' && !single) return;
                allDiffResults = allDiffsToCheck
                    .map(diff => diff === targetDifficulty ? single : calcDiffResult(song, diff))
                    .filter(Boolean);
                chartsBySong.set(song, allDiffResults);
            }
            const best = targetDifficulty === 'best'
                ? [...allDiffResults].sort(compareCharts)[0]
                : allDiffResults.find(result => result.difficulty === targetDifficulty);
            if (!best) return;

            const baseRow = {
                id: song.id,
                name: song.name,
                title_jp: song.title_jp,
                title_hi: song.title_hi,
                title_hangul: song.title_hangul,
                length: song.length,
                mv: song.mv,
                unit: song.unit,
                release_date: song.release_date,
                searchText: [
                    song.name,
                    song.title_jp,
                    song.title_hi,
                    song.title_hangul
                ].map(normalizeSearchText).join('\n'),
                allDiffs: allDiffResults
            };
            calculatedResults.push({ ...baseRow, ...best, rowKey: String(song.id), autoDurationSeconds: best.musicTime });

            // 전체 난이도 보기일 때만, 최고 행과 다른 지정 채보를 따로 한 줄 더 넣는다.
            if (isSoloMode && targetDifficulty === 'best') {
                SOLO_PINNED_CHARTS
                    .filter(chart => chart.songId === Number(song.id) && chart.difficulty !== best.difficulty)
                    .forEach(chart => {
                        const pinned = allDiffResults.find(result => result.difficulty === chart.difficulty);
                        if (!pinned) return;
                        calculatedResults.push({
                            ...baseRow,
                            ...pinned,
                            rowKey: `${song.id}:${chart.difficulty}`,
                            autoDurationSeconds: pinned.musicTime,
                        });
                    });
            }
        });

        // Set used params state
        setUsedParams({
            power: totalPower,
            effi: eventBonus,
            skills,
            maxSkills,
        });

        // Initial Sort
        sortResults(calculatedResults, sortKey, sortOrder);
        if (!resultsBeforePause.current) setCurrentPage(1);
        setIsCalculating(false);
    });

    useEffect(() => {
        if (!isVisible || songOptions.length === 0 || musicMetaLookup.size === 0) return;

        setIsCalculating(true);
        const timer = window.setTimeout(() => calculateAll(calculationDeckKey), 0);
        return () => window.clearTimeout(timer);
    }, [isVisible, calculationDeckKey, targetDifficulty, songOptions, musicMetaLookup, energyUsed, liveType, skillPush, maxLevel]);

    const sortResults = (data, key, order) => {
        const sorted = [...data].sort((a, b) => {
            if (key === 'release_date') {
                const dateA = a.release_date ? new Date(a.release_date).getTime() : 0;
                const dateB = b.release_date ? new Date(b.release_date).getTime() : 0;
                if (order === 'desc') return dateB - dateA;
                return dateA - dateB;
            }

            if (key === 'rank') {
                // Ranks are S, A, B, C, D (S is best/highest value logically).
                // We'll map them to numeric values for easy comparison. Null/Undefined = -1.
                const rankToNum = { 'S': 5, 'A': 4, 'B': 3, 'C': 2, 'D': 1 };
                const rankA = rankToNum[a.minRank] || -1;
                const rankB = rankToNum[b.minRank] || -1;

                if (rankA !== rankB) {
                    if (order === 'desc') return rankB - rankA;
                    return rankA - rankB;
                }

                // If same rank, sort by rankGap
                if (order === 'desc') return b.rankGap - a.rankGap;
                return a.rankGap - b.rankGap;
            }

            let valA = key === 'length'
                ? (a.length || Infinity)
                : (isAutoMode ? a.averageEP : a.maxEP);
            let valB = key === 'length'
                ? (b.length || Infinity)
                : (isAutoMode ? b.averageEP : b.maxEP);

            if (order === 'desc') return valB - valA;
            return valA - valB;
        });
        setResults(sorted);
    };

    const handleSortToggle = (key) => {
        let newOrder = 'desc';
        if (sortKey === key) {
            newOrder = sortOrder === 'desc' ? 'asc' : 'desc';
        }
        setSortKey(key);
        setSortOrder(newOrder);
        sortResults(results, key, newOrder);
    };

    const handleRowClick = (id) => {
        setExpandedRow(expandedRow === id ? null : id);
    };

    const currentItems = useMemo(() => {
        const indexOfLastItem = currentPage * itemsPerPage;
        const indexOfFirstItem = indexOfLastItem - itemsPerPage;
        return filteredResults.slice(indexOfFirstItem, indexOfLastItem);
    }, [filteredResults, currentPage]);

    const totalPages = Math.ceil(filteredResults.length / itemsPerPage);
    useEffect(() => {
        if (!isActive) resultsBeforePause.current = results;
        else if (!isVisible) resultsBeforePause.current = null;
        else if (resultsBeforePause.current && resultsBeforePause.current !== results) {
            setCurrentPage(page => Math.min(page, Math.max(1, totalPages)));
            resultsBeforePause.current = null;
        }
    }, [isActive, isVisible, results, totalPages]);

    if (!isVisible) return null;

    return (
        <div className="w-full mt-2 animate-fade-in">
            {/* Deck Spec Display */}

            <div className="w-full">
                {/* Header Control */}
                {/* Search Input Row (New Line) */}
                {isSearchOpen && (
                    <div className="bg-white px-4 py-2 rounded-t-lg border-b border-gray-200 animate-fade-in-down flex items-center gap-2">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                        </svg>
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder={
                                language === 'ko'
                                    ? '곡 제목, 히라가나, 한글 발음으로 검색...'
                                    : language === 'ja'
                                        ? '曲名・ひらがなで検索...'
                                        : 'Search by title...'
                            }
                            className="w-full text-sm outline-none bg-transparent"
                            autoFocus
                        />
                        <button
                            onClick={() => {
                                setSearchQuery('');
                                setIsSearchOpen(false);
                            }}
                            className="text-gray-400 hover:text-red-500 transition-colors"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                                <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                            </svg>
                        </button>
                    </div>
                )}

                {/* Header Control */}
                <div className={`grid grid-cols-[minmax(0,1fr)_fit-content(40%)] items-center gap-2 bg-gray-50 px-2 md:px-4 py-2 border-b border-gray-200 ${isSearchOpen ? '' : 'rounded-t-lg'}`}>
                    <div className="flex min-w-0 flex-wrap items-start gap-x-2 gap-y-1">
                        {/* Search Trigger (Left of Difficulty) */}
                        {!isSearchOpen && (
                            <button
                                onClick={() => setIsSearchOpen(true)}
                                className="p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-full transition-colors"
                                title="Search"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                                </svg>
                            </button>
                        )}
                        <div className="flex shrink-0 flex-col items-start gap-1">
                            {/* Badge Selector */}
                            <div className="relative">
                                <button
                                    onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                                    className="outline-none focus:ring-2 focus:ring-indigo-200 rounded-full"
                                >
                                    <span
                                        className="inline-flex items-center justify-center px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide leading-tight shadow-sm w-auto whitespace-nowrap"
                                        style={DIFFICULTY_COLORS[targetDifficulty]}
                                    >
                                        {targetDifficulty === 'best' ? t('power.difficulty_setting') : DIFFICULTY_LABELS[targetDifficulty]}
                                    </span>
                                </button>

                                {isDropdownOpen && (
                                    <>
                                        <div
                                            className="fixed inset-0 z-10"
                                            onClick={() => setIsDropdownOpen(false)}
                                        ></div>
                                        <div className="absolute top-full left-0 mt-2 bg-white rounded-lg shadow-xl border border-gray-100 p-2 z-20 flex flex-col gap-1 min-w-[100px]">
                                            {['best', 'master', 'expert', 'hard', 'normal', 'easy', 'append'].map(diff => (
                                                <button
                                                    key={diff}
                                                    onClick={() => {
                                                        setTargetDifficulty(diff);
                                                        setIsDropdownOpen(false);
                                                    }}
                                                    className="flex items-center gap-2 px-2 py-1.5 hover:bg-gray-50 rounded-md w-full text-left transition-colors"
                                                >
                                                    <span
                                                        className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wide leading-tight shadow-sm w-auto min-w-[36px]"
                                                        style={DIFFICULTY_COLORS[diff]}
                                                    >
                                                        {diff === 'best' ? t('power.difficulty_setting') : DIFFICULTY_LABELS[diff]}
                                                    </span>
                                                </button>
                                            ))}
                                        </div>
                                    </>
                                )}
                            </div>
                            {!isAutoMode && (
                                <div className="flex items-center gap-1 whitespace-nowrap text-[10px] font-bold text-gray-700 md:text-xs">
                                    <span>{t('power.max_level_label')}</span>
                                    <CustomSelectDropdown
                                        ariaLabel={t('power.max_level_label')}
                                        value={maxLevel ?? ''}
                                        options={MAX_LEVEL_OPTIONS}
                                        onChange={(value) => setSelectedMaxLevel(value === '' ? null : value)}
                                        buttonClassName="!h-6 !pl-2 !pr-6 !text-xs"
                                    />
                                </div>
                            )}
                        </div>


                        <button
                            onClick={() => setAppliedDeck({ liveType, deckKey })}
                            disabled={!deckChangePending}
                            className="shrink-0 rounded p-1.5 text-indigo-600 transition-colors hover:bg-indigo-50 disabled:cursor-not-allowed disabled:text-gray-300"
                            title={t('power.refresh_scores_now')}
                            aria-label={t('power.refresh_scores_now')}
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                            </svg>
                        </button>
                        {/* Refresh Label and Efficiency Checkbox */}
                        <div className="flex min-w-0 flex-1 basis-20 flex-wrap items-start gap-x-2 gap-y-1 self-center md:gap-x-3">
                            <span className="min-w-0 py-1 text-[10px] md:text-xs text-gray-500 font-medium">
                                {t('power.refresh_after_modify')}
                            </span>

                            {isAutoMode && (
                                <div className="flex min-w-0 max-w-full flex-col items-start gap-1">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setHideInefficientSongs(!isEfficiencyOrder);
                                            setIsEfficiencyFilterPaused(false);
                                            setCurrentPage(1);
                                        }}
                                        aria-pressed={isEfficiencyOrder}
                                        aria-describedby={isEfficiencyOrder ? efficiencyNoteId : undefined}
                                        className={`px-2 py-1 rounded-md text-[10px] md:text-xs font-bold transition-all whitespace-nowrap border ${isEfficiencyOrder
                                            ? 'bg-indigo-50 text-indigo-600 border-indigo-200 shadow-sm'
                                            : 'bg-white text-gray-500 border-gray-200 hover:bg-gray-50'
                                            }`}
                                    >
                                        {t('auto.hide_inefficient')}
                                    </button>
                                    {isEfficiencyOrder && (
                                        <p id={efficiencyNoteId} className="text-[9px] leading-tight text-gray-500 md:text-[10px]">
                                            {t('auto.hide_inefficient_note')}
                                        </p>
                                    )}
                                </div>
                            )}
                            <button
                                onClick={() => handleSortToggle('release_date')}
                                className={`flex items-center gap-1 px-2 py-1 rounded-md text-[10px] md:text-xs font-bold transition-all whitespace-nowrap border ${sortKey === 'release_date'
                                    ? 'bg-indigo-50 text-indigo-600 border-indigo-200 shadow-sm'
                                    : 'bg-white text-gray-500 border-gray-200 hover:bg-gray-50'
                                    }`}
                            >
                                {language === 'ko' ? '출시순' : (language === 'ja' ? 'リリース順' : 'Release')}
                                {sortKey === 'release_date' && (
                                    <svg xmlns="http://www.w3.org/2000/svg" className={`h-3 w-3 transition-transform ${sortOrder === 'asc' ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                    </svg>
                                )}
                            </button>
                        </div>
                    </div>

                    {usedParams && (() => {
                        const { power, effi, skills, maxSkills } = usedParams;
                        let pDisplay = (power / 10000).toFixed(1);
                        if (pDisplay.endsWith('.0')) pDisplay = pDisplay.slice(0, -2);
                        const suffixMap = { ko: '만', ja: '万', en: '0k' };
                        const suffix = suffixMap[language] || '만';
                        const internalLabel = { ko: '내부치', ja: '実効値', en: 'Skill' }[language] || '내부치';

                        // Calculate average if detailed
                        let displayedSkill = 0;
                        let isAvg = false;
                        if (skills && skills.length > 0) {
                            const sum = skills.reduce((a, b) => a + b, 0);
                            const avg = Math.round((sum / skills.length) * 10) / 10;
                            // Check if all are same
                            const allSame = skills.every(s => s === skills[0]);
                            if (allSame) {
                                displayedSkill = skills[0];
                            } else {
                                displayedSkill = avg;
                                isAvg = true;
                            }
                        }

                        return (
                            <div className="min-w-0 justify-self-end text-right leading-tight">
                                <div className="whitespace-nowrap text-sm md:text-base font-black text-blue-600 tracking-tighter" style={{ fontFamily: 'sans-serif' }}>
                                    {pDisplay}{suffix}/{effi}%
                                </div>
                                {!isAutoMode && (
                                    <div className="text-[10px] md:text-xs font-bold text-blue-500">
                                        {isSoloMode ? (
                                            <>
                                                <span className="mr-1 whitespace-nowrap rounded bg-emerald-50 px-1 text-emerald-600">
                                                    {t('power.solo_scores_badge')}
                                                </span>
                                                <span className="whitespace-nowrap">{t('auto.member_skills')}</span>{' '}{skills.map((skill, index) => {
                                                    const max = maxSkills?.[index] ?? skill;
                                                    return (
                                                        <React.Fragment key={index}>
                                                            {index > 0 && ' / '}
                                                            <span className="whitespace-nowrap">{max === skill ? `${skill}%` : `${skill}–${max}%`}</span>
                                                        </React.Fragment>
                                                    );
                                                })}
                                            </>
                                        ) : (
                                            <>{internalLabel}:{displayedSkill}%{isAvg && <span className="text-[9px] font-normal ml-0.5">({tx('평균')})</span>}</>
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                    })()}
                </div>

                {isSoloMode && (
                    <div className="bg-white px-2 md:px-4 py-2 border-x border-b border-gray-200">
                        <div className="flex items-center justify-between gap-2">
                            <label htmlFor="solo-play-extra-seconds" className="text-[11px] md:text-xs font-bold text-gray-700">
                                {t('power.solo_play_time_label')}
                            </label>
                            <div className="flex items-center gap-1">
                                <span className="text-[11px] md:text-xs font-bold text-gray-500">{t('power.solo_play_time_prefix')}</span>
                                <input
                                    id="solo-play-extra-seconds"
                                    type="number"
                                    min="0"
                                    max={SOLO_PLAY_EXTRA_SECONDS_MAX}
                                    inputMode="numeric"
                                    value={soloPlayExtraSeconds}
                                    onChange={(event) => {
                                        const rawValue = event.target.value;
                                        if (rawValue === '') {
                                            setSoloPlayExtraSeconds('');
                                            return;
                                        }
                                        const value = Math.floor(Number(rawValue));
                                        if (!Number.isFinite(value)) return;
                                        setSoloPlayExtraSeconds(String(Math.min(SOLO_PLAY_EXTRA_SECONDS_MAX, Math.max(0, value))));
                                    }}
                                    onBlur={() => setSoloPlayExtraSeconds(String(normalizedSoloPlayExtraSeconds))}
                                    onFocus={(event) => event.target.select()}
                                    placeholder={String(SOLO_PLAY_EXTRA_SECONDS)}
                                    className="w-12 text-center bg-white border border-gray-200 rounded-lg px-1 py-1 text-xs font-bold text-gray-800 focus:outline-none focus:ring-2 focus:ring-indigo-400"
                                />
                                <span className="text-[11px] md:text-xs font-bold text-gray-500">{t('power.solo_play_time_suffix')}</span>
                            </div>
                        </div>
                        <p className="mt-1 text-[10px] md:text-[11px] font-medium leading-snug text-gray-500">
                            {t('power.solo_play_time_note', { seconds: SOLO_PLAY_EXTRA_SECONDS })}
                        </p>
                    </div>
                )}

                <div className="flex items-center justify-between gap-2 border-x border-b border-gray-200 bg-white px-2 py-2 md:px-4">
                    <CardFilterBar
                        unitOnly
                        filterOptions={SONG_UNIT_FILTER_OPTIONS}
                        selectedUnits={selectedUnits}
                        setSelectedUnits={(units) => {
                            if (isAutoMode && (!selectedUnits.length || !units.length)) {
                                setIsEfficiencyFilterPaused(units.length > 0);
                            }
                            setSelectedUnits(units);
                            setCurrentPage(1);
                            setExpandedRow(null);
                        }}
                    />
                    <label className="inline-flex items-center gap-1.5 whitespace-nowrap text-[11px] font-bold text-gray-500 select-none">
                        <input
                            type="checkbox"
                            checked={show3DOnly}
                            onChange={(event) => setShow3DOnly(event.target.checked)}
                            className="h-3.5 w-3.5 accent-indigo-600"
                        />
                        {language === 'ko' ? '3D만' : language === 'ja' ? '3Dのみ' : '3D only'}
                    </label>
                </div>

                <div className="overflow-hidden rounded-b-lg border border-gray-200 border-t-0">
                    {isCalculating ? (
                        <div className="flex flex-col items-center justify-center py-12 gap-4">
                            <div className="w-10 h-10 border-4 border-indigo-200 border-t-indigo-500 rounded-full animate-spin"></div>
                            <p className="text-gray-500 font-medium animate-pulse">Calculating...</p>
                        </div>
                    ) : (
                        <table className="w-full text-left border-collapse table-fixed">
                            <thead>
                                <tr className="bg-white text-gray-600 text-[10px] md:text-xs uppercase tracking-normal md:tracking-wider border-b border-gray-200">
                                    <th className="px-0.5 py-1 md:px-1.5 md:py-2 font-bold text-center select-none w-7 md:w-9">#</th>
                                    <th className="px-0.5 py-1 md:px-1.5 md:py-2 font-bold text-left select-none w-auto">{tx('곡명')}</th>
                                    <th
                                        className="px-0.5 py-1 md:px-1.5 md:py-2 font-bold text-center select-none w-[40px] min-w-[40px] md:w-[56px] md:min-w-[56px] cursor-pointer hover:bg-gray-50 transition-colors group"
                                        onClick={() => handleSortToggle('rank')}
                                    >
                                        <div className="flex items-center justify-center gap-0.5">
                                            {tx('난이도')}
                                            {isAutoMode && (
                                                <svg xmlns="http://www.w3.org/2000/svg" className={`h-3 w-3 transition-transform ${sortKey === 'rank' ? (sortOrder === 'asc' ? 'rotate-180' : '') : 'opacity-0 group-hover:opacity-50'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                                </svg>
                                            )}
                                        </div>
                                    </th>
                                    <th
                                        className={`px-0.5 py-1 md:px-1.5 md:py-2 font-bold text-center select-none cursor-pointer hover:bg-gray-50 transition-colors group ${isAutoMode ? 'w-[56px] min-w-[56px] md:w-[80px] md:min-w-[80px]' : 'w-[40px] min-w-[40px] md:w-[60px] md:min-w-[60px]'}`}
                                        onClick={() => handleSortToggle('length')}
                                    >
                                        <div className="flex items-center justify-center gap-1">
                                            <div className="flex flex-col items-center">
                                                <span>{tx('길이')}</span>
                                                {isAutoMode && <span className="text-[9px] text-pink-500 font-bold leading-none">{tx('99오토')}</span>}
                                            </div>
                                            <svg xmlns="http://www.w3.org/2000/svg" className={`h-3 w-3 transition-transform ${sortKey === 'length' ? (sortOrder === 'asc' ? 'rotate-180' : '') : 'opacity-0 group-hover:opacity-50'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                            </svg>
                                        </div>
                                    </th>
                                    <th
                                        className={`px-0.5 py-1 md:px-1.5 md:py-2 font-bold text-center select-none cursor-pointer hover:bg-gray-50 transition-colors group ${isSoloMode ? 'w-[60px] min-w-[60px] md:w-[100px] md:min-w-[100px]' : 'w-[68px] min-w-[68px] md:w-[110px] md:min-w-[110px]'}`}
                                        onClick={() => handleSortToggle('maxEP')}
                                    >
                                        <div className="flex items-center justify-center gap-1">
                                            {language === 'ko'
                                                ? (isAutoMode ? '평균 이벤포' : '최대 이벤포')
                                                : language === 'ja'
                                                    ? (isAutoMode ? '平均EP' : '最大EP')
                                                    : (isAutoMode ? 'Avg EP' : 'Max EP')}
                                            <svg xmlns="http://www.w3.org/2000/svg" className={`h-3 w-3 transition-transform ${sortKey === 'maxEP' ? (sortOrder === 'asc' ? 'rotate-180' : '') : 'opacity-0 group-hover:opacity-50'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                            </svg>
                                        </div>
                                    </th>
                                    {isSoloMode && (
                                        <th
                                            className="px-0.5 py-1 md:px-1.5 md:py-2 font-bold text-center select-none cursor-pointer hover:bg-gray-50 transition-colors group w-[60px] min-w-[60px] md:w-[96px] md:min-w-[96px]"
                                            onClick={() => handleSortToggle('hourlyEP')}
                                        >
                                            <div className="flex items-center justify-center gap-1">
                                                {t('power.solo_hourly_header')}
                                                <svg xmlns="http://www.w3.org/2000/svg" className={`h-3 w-3 transition-transform ${sortKey === 'hourlyEP' ? (sortOrder === 'asc' ? 'rotate-180' : '') : 'opacity-0 group-hover:opacity-50'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                                </svg>
                                            </div>
                                        </th>
                                    )}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 bg-white">
                                {usedParams && filteredResults.length === 0 && (
                                    <tr>
                                        <td colSpan={isSoloMode ? 6 : 5} className="px-2 py-6 text-center text-sm text-gray-500">
                                            {tx('조건에 맞는 곡이 없습니다.')}
                                        </td>
                                    </tr>
                                )}
                                {currentItems.map((res, idx) => {
                                    const rank = (currentPage - 1) * itemsPerPage + idx + 1;
                                    const isExpanded = expandedRow === res.rowKey;
                                    return (
                                        <React.Fragment key={res.rowKey}>
                                            <tr
                                                className={`hover:bg-gray-50 transition-colors duration-200 group/row cursor-pointer ${isExpanded ? 'bg-indigo-50/50' : ''}`}
                                                onClick={() => handleRowClick(res.rowKey)}
                                            >
                                                <td
                                                    className="px-0.5 py-1 md:px-1.5 md:py-2 text-center text-white text-xs font-bold shadow-sm"
                                                    style={{ backgroundColor: UNIT_COLORS[res.unit] || '#9ca3af' }}
                                                >
                                                    {rank}
                                                </td>
                                                <td className="px-0.5 py-1 md:px-1.5 md:py-2 text-left align-middle">
                                                    <div className="flex items-center gap-1 w-full">
                                                        <span className="text-gray-800 text-[13px] md:text-base font-medium block truncate">
                                                            {language === 'ko' ? res.name : res.title_jp}
                                                        </span>
                                                        {res.mv === 3 && (
                                                            <span className="shrink-0 inline-flex items-center justify-center px-1 py-[1px] rounded text-[9px] font-bold border border-yellow-400 text-yellow-400 bg-slate-700 leading-none select-none">
                                                                3D
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="px-0.5 py-1 md:px-1.5 md:py-2 text-center align-middle">
                                                    <div className="flex flex-col items-center justify-center gap-1">
                                                        <span
                                                            className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wide leading-tight shadow-sm"
                                                            style={DIFFICULTY_COLORS[res.difficulty]}
                                                        >
                                                            {DIFFICULTY_LABELS[res.difficulty]}
                                                        </span>
                                                        {isAutoMode && res.minRank && (
                                                            <span className={`text-[10px] md:text-xs font-bold ${res.minRank === 'S' ? 'text-transparent bg-clip-text bg-gradient-to-r from-purple-500 to-pink-500' :
                                                                res.minRank === 'A' ? 'text-pink-500' :
                                                                    res.minRank === 'B' ? 'text-blue-500' :
                                                                        'text-gray-500'
                                                                }`}>
                                                                {res.minRank}
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="px-0.5 py-1 md:px-1.5 md:py-2 text-center align-middle">
                                                    <div className="flex flex-col items-center">
                                                        <span className="text-gray-500 text-xs font-medium">
                                                            {(() => {
                                                                if (!res.length) return '-';
                                                                const min = Math.floor(res.length / 60);
                                                                const sec = res.length % 60;
                                                                return `${min}:${sec.toString().padStart(2, '0')}`;
                                                            })()}
                                                        </span>
                                                        {isAutoMode && res.length && (
                                                            <span className="text-[10px] text-pink-500 font-bold mt-0.5 whitespace-nowrap">
                                                                {(() => {
                                                                    const totalAutoSecs = (res.length + 30) * 99;
                                                                    const hours = Math.floor(totalAutoSecs / 3600);
                                                                    const minutes = Math.floor((totalAutoSecs % 3600) / 60);
                                                                    return tx('{h}시간 {m}분', { h: hours, m: minutes });
                                                                })()}
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="px-0.5 py-1 md:px-1.5 md:py-2 text-center align-middle">
                                                    <span className={`text-blue-600 ${isSoloMode ? 'text-[13px]' : 'text-sm'} md:text-lg font-bold tracking-tight tabular-nums`}>
                                                        {(isAutoMode ? res.averageEP : res.maxEP).toLocaleString()}
                                                    </span>
                                                </td>
                                                {isSoloMode && (
                                                    <td className="px-0.5 py-1 md:px-1.5 md:py-2 text-center align-middle">
                                                        {res.soloPlaySeconds > 0 ? (
                                                            <div className="flex flex-col items-center leading-tight whitespace-nowrap">
                                                                <span className="text-sky-600 text-xs md:text-base font-bold tracking-tight tabular-nums">
                                                                    {res.soloHourlyEP.toLocaleString()}
                                                                </span>
                                                                <span className="mt-0.5 text-[10px] text-gray-400 font-medium">
                                                                    {t('power.solo_hourly_plays', { count: res.soloPlaysPerHour.toFixed(1) })}
                                                                </span>
                                                            </div>
                                                        ) : '-'}
                                                    </td>
                                                )}
                                            </tr>
                                            {isExpanded && (
                                                <tr className="bg-gray-50">
                                                    <td colSpan={isSoloMode ? 6 : 5} className="p-3">
                                                        <div className="bg-white rounded-lg border border-gray-100 overflow-hidden shadow-sm max-w-sm mx-auto">
                                                            <table className="w-full text-xs">
                                                                <thead className="bg-gray-50 text-gray-500 border-b border-gray-100">
                                                                    <tr>
                                                                        <th className="py-2 px-2 text-center">Diff</th>
                                                                        <th className="py-2 px-2 text-center">Min EP</th>
                                                                        <th className="py-2 px-2 text-center">Max EP</th>
                                                                    </tr>
                                                                </thead>
                                                                <tbody className="divide-y divide-gray-50">
                                                                    {res.allDiffs.map(d => (
                                                                        <tr key={d.difficulty} className={d.difficulty === res.difficulty ? "bg-indigo-50" : ""}>
                                                                            <td className="py-1.5 px-2 text-center">
                                                                                <span
                                                                                    className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-full text-[9px] text-white font-bold"
                                                                                    style={DIFFICULTY_COLORS[d.difficulty]}
                                                                                >
                                                                                    {DIFFICULTY_LABELS[d.difficulty]}
                                                                                </span>
                                                                            </td>
                                                                            <td className="py-1.5 px-2 text-center text-gray-500">
                                                                                {d.minEP.toLocaleString()}
                                                                            </td>
                                                                            <td className="py-1.5 px-2 text-center font-bold text-indigo-600">
                                                                                {d.maxEP.toLocaleString()}
                                                                            </td>
                                                                        </tr>
                                                                    ))}
                                                                </tbody>
                                                            </table>
                                                        </div>
                                                    </td>
                                                </tr>
                                            )}
                                        </React.Fragment>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                </div>

                {/* Footer */}
                {filteredResults.length > 0 && !isCalculating && (
                    <div className="px-4 py-3 border border-t-0 border-gray-200 rounded-b-lg bg-gray-50">
                        <div className="flex justify-center items-center gap-4">
                            <button
                                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                                disabled={currentPage === 1}
                                className="px-3 py-1 bg-white border border-gray-200 rounded text-xs font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-50"
                            >
                                Prev
                            </button>
                            <span className="text-xs font-medium text-gray-600">
                                {currentPage} / {totalPages}
                            </span>
                            <button
                                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                                disabled={currentPage === totalPages}
                                className="px-3 py-1 bg-white border border-gray-200 rounded text-xs font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-50"
                            >
                                Next
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default AllSongsTable;
