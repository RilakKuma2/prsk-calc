import React, { useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { InputTableWrapper, InputRow, SectionHeaderRow } from './common/InputComponents';
import { calculateScoreRange } from '../utils/calculator';
import { calculateNoteScore, noteInput } from '../utils/noteScoreClient';
import useProgressiveNoteScores from '../hooks/useProgressiveNoteScores';
import { buildMusicMetaLookup, getMusicMetas, getSongOptionsSync, searchSongOptionsSync } from '../utils/dataLoader';
import { LiveType } from 'sekai-calculator';
import { chartViewerUrl } from '../config/env';
import { useTranslation } from '../contexts/LanguageContext';
import CustomSelectDropdown from './common/CustomSelectDropdown';
import SkillPushControl, { SkillPushHelp } from './common/SkillPushControl';

import { CHALLENGE_REFERENCE_DECK as DEFAULT_CHALLENGE_DECK, rankChallengeMetas } from '../lib/liveScore';

const EMPTY_CHALLENGE_DECK = {
    totalPower: '',
    skillLeader: '',
    skillMember2: '',
    skillMember3: '',
    skillMember4: '',
    skillMember5: ''
};
const CHALLENGE_DISPLAY_LIMIT = 100;
// Lines under the detail scores: squeeze, then drop, with normal replacing the active mode.
const ALTERNATE_VARIANTS = { normal: ['squeezed', 'dropped'], squeezed: ['normal', 'dropped'], dropped: ['squeezed', 'normal'] };
const ALTERNATE_LABEL_COLORS = { normal: 'text-gray-500', squeezed: 'text-indigo-500', dropped: 'text-orange-500' };
let cachedTopChallengeTargets = null;

const buildPaginationItems = (currentPage, totalPages, maxItems) => {
    if (totalPages <= 0) return [];

    const maxVisibleItems = Math.max(5, Math.min(maxItems, totalPages));
    if (totalPages <= maxVisibleItems) {
        return Array.from({ length: totalPages }, (_, i) => i + 1);
    }

    const makeItems = (start, end) => {
        const items = [1];
        if (start > 2) items.push({ type: 'ellipsis', key: 'start' });
        for (let page = start; page <= end; page += 1) {
            items.push(page);
        }
        if (end < totalPages - 1) items.push({ type: 'ellipsis', key: 'end' });
        items.push(totalPages);
        return items;
    };

    const middleSlots = Math.max(1, maxVisibleItems - 2);
    let start = Math.max(2, currentPage - Math.floor((middleSlots - 1) / 2));
    let end = Math.min(totalPages - 1, start + middleSlots - 1);
    start = Math.max(2, Math.min(start, end - middleSlots + 1));

    let items = makeItems(start, end);
    while (items.length > maxVisibleItems && start <= end) {
        if (currentPage - start > end - currentPage) {
            start += 1;
        } else {
            end -= 1;
        }
        items = makeItems(start, end);
    }

    return items;
};

const getSongDisplayName = (song, language) => {
    if (!song) return '';
    if (language === 'ko') return song.name || song.title_jp || '';
    if (language === 'ja') return song.title_jp || song.name || '';
    return song.title_en || song.title_jp || song.name || '';
};

const getSongLevel = (song, difficulty) => {
    const level = song?.levels?.[difficulty];
    return level === undefined ? null : level;
};

const buildTopChallengeTargets = (musicMetas, skillPush) => {
    if (cachedTopChallengeTargets?.musicMetas === musicMetas && cachedTopChallengeTargets.skillPush === skillPush) return cachedTopChallengeTargets.targets;

    const songs = getSongOptionsSync();
    const songsById = new Map(songs.map(song => [Number(song.id), song]));
    const targets = rankChallengeMetas(musicMetas.filter(meta => songsById.has(Number(meta.music_id))), { skillPush })
        .map(row => ({ id: row.musicId, difficulty: row.difficulty,
            level: getSongLevel(songsById.get(row.musicId), row.difficulty), referenceMax: row.referenceMax }));

    cachedTopChallengeTargets = { musicMetas, skillPush, targets };
    return targets;
};

const getOrderedMemberIds = (orderedSkills, members) => {
    const availableMembers = [...members];

    return orderedSkills.map((skill) => {
        const memberIndex = availableMembers.findIndex(member => member.skill === Number(skill));
        const [member] = availableMembers.splice(memberIndex >= 0 ? memberIndex : 0, 1);
        return member.id;
    });
};

function SkillOrderEditor({ result, calculationInput, variant, alternates, scoreRows, rowKey }) {
    const { t } = useTranslation();
    const headerRef = useRef(null);
    const [scorePosition, setScorePosition] = useState(null);
    useLayoutEffect(() => {
        const header = headerRef.current;
        const row = scoreRows.current.get(rowKey);
        if (!header || !row) return undefined;
        const update = () => {
            const cells = Array.from(row.cells).slice(-2);
            if (cells.length !== 2) return;
            const origin = header.getBoundingClientRect().left;
            const [max, min] = cells.map(cell => cell.getBoundingClientRect());
            setScorePosition({ controls: Math.max(0, max.left - origin - 8),
                max: max.left + max.width / 2 - origin, min: min.left + min.width / 2 - origin });
        };
        update();
        const observer = new ResizeObserver(update);
        observer.observe(header);
        observer.observe(row);
        Array.from(row.cells).forEach(cell => observer.observe(cell));
        return () => observer.disconnect();
    }, [scoreRows, rowKey]);
    // Alternate-score labels hang left of the max column; keep the controls clear of them.
    const [labelEdge, setLabelEdge] = useState(null);
    const labelText = alternates.map(item => item.label).join('|');
    useLayoutEffect(() => {
        const header = headerRef.current;
        if (!header) return;
        const origin = header.getBoundingClientRect().left;
        const lefts = Array.from(header.querySelectorAll('[data-alt-label]'), label => label.getBoundingClientRect().left - origin);
        const edge = lefts.length ? Math.round(Math.min(...lefts)) : null;
        setLabelEdge(previous => previous === edge ? previous : edge);
    }, [scorePosition, labelText]);
    const controlsWidth = scorePosition
        ? Math.max(0, Math.min(scorePosition.controls, labelEdge == null ? Infinity : labelEdge - 8)) : '55%';
    const memberValues = [calculationInput.skillLeader, calculationInput.skillMember2,
        calculationInput.skillMember3, calculationInput.skillMember4, calculationInput.skillMember5].map(Number);
    const members = memberValues.map((skill, i) => ({ id: i, shortLabel: i === 0 ? 'L' : String(i + 1), skill }));
    const optimalOrderIds = getOrderedMemberIds(result.maxPermutation, members);
    const scope = JSON.stringify([calculationInput.songId, calculationInput.difficulty, calculationInput.totalPower, memberValues]);
    const [isEditing, setIsEditing] = useState(false);
    const [orderedMemberIds, setOrderedMemberIds] = useState(optimalOrderIds);
    const [selectedSlotIndex, setSelectedSlotIndex] = useState(null);
    const [customState, setCustomState] = useState(null);
    useEffect(() => {
        setIsEditing(false);
        setSelectedSlotIndex(null);
        setCustomState(null);
    }, [scope]);
    const displayedIds = isEditing ? orderedMemberIds : optimalOrderIds;
    const orderedSkills = displayedIds.map(id => members[id].skill);
    const request = JSON.stringify(noteInput({ ...calculationInput, orderedSkills, precomputeSkillPush: true, precomputeSkillDrop: true }));
    useEffect(() => {
        if (!isEditing) return undefined;
        const controller = new AbortController();
        calculateNoteScore(JSON.parse(request), 'solo', { signal: controller.signal, priority: 20 })
            .then(variants => { if (!controller.signal.aborted) setCustomState({ request, variants }); })
            .catch(() => { if (!controller.signal.aborted) setCustomState({ request, error: true }); });
        return () => controller.abort();
    }, [isEditing, request]);
    const activeCustom = customState?.request === request ? customState : null;
    const activeResult = isEditing ? activeCustom?.variants?.[variant] : result;
    const displayedScore = isEditing ? activeResult?.score : result.max;
    const dropped = variant === 'dropped';
    // Per-activation score change: squeeze gains, or losses when edge notes are dropped.
    const gains = dropped ? activeResult?.skillDropLosses : activeResult?.skillPushGains;
    const gainHelp = t(dropped ? 'challenge_score.drop_loss_help' : 'challenge_score.squeeze_gain_help');
    const gainClass = dropped ? 'text-blue-500' : 'text-pink-500';
    const handleSlotClick = index => {
        if (selectedSlotIndex === null) { setSelectedSlotIndex(index); return; }
        if (selectedSlotIndex !== index) setOrderedMemberIds(current => {
            const next = [...current];
            [next[selectedSlotIndex], next[index]] = [next[index], next[selectedSlotIndex]];
            return next;
        });
        setSelectedSlotIndex(null);
    };
    const gainText = index => gains ? `${gains[index] >= 0 ? '+' : ''}${gains[index].toLocaleString()}` : '—';
    return <div>
        <div ref={headerRef} className="relative mb-2 min-h-[2.5rem] flex items-center">
        <div className="flex flex-wrap items-center gap-2" style={{ width: controlsWidth }}>
            <h4 className="text-sm md:text-base font-bold text-gray-700">
                {t(isEditing ? 'challenge_score.custom_skill_order' : 'challenge_score.optimal_skill_order')}
            </h4>
            <SkillPushHelp label={gainHelp} description={gainHelp} />
            <button type="button" onClick={() => {
                if (!isEditing) setOrderedMemberIds(optimalOrderIds);
                setSelectedSlotIndex(null);
                setIsEditing(value => !value);
            }} className="shrink-0 rounded-md border border-indigo-200 bg-indigo-50 text-indigo-600 px-2 py-1 text-[11px] md:text-xs font-bold">
                {t(isEditing ? 'challenge_score.restore_optimal_order' : 'challenge_score.set_custom_skill_order')}
            </button>
            {isEditing && <span className="tabular-nums text-xs font-bold text-indigo-600">
                {displayedScore == null
                    ? t(activeCustom?.error ? 'power.note_failed' : 'power.note_calculating') : displayedScore.toLocaleString()}
            </span>}
        </div>
        {/* Numbers centre under the row's max/min scores; labels sit once, left of the max column. */}
        {[['max', '67.5%', 'text-pink-500'], ['min', '90%', 'text-blue-500']].map(([field, fallback, color]) =>
            <div key={field} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1"
                style={{ left: scorePosition?.[field] ?? fallback }}>
                {alternates.map(item => <span key={item.key} aria-label={`${item.label}: ${item[field] ?? '—'}`}
                    className={`relative whitespace-nowrap text-xs md:text-sm font-semibold leading-tight tabular-nums ${color}`}>
                    {field === 'max' && <span data-alt-label aria-hidden="true"
                        className={`absolute right-full mr-2 text-[11px] md:text-[13px] font-medium ${ALTERNATE_LABEL_COLORS[item.key]}`}>{item.label}</span>}
                    {item[field]?.toLocaleString() ?? '—'}
                </span>)}
            </div>)}
        </div>
        <div className="grid grid-cols-6 gap-0.5 md:gap-2 pb-2">
            {displayedIds.map((id, index) => {
                const member = members[id];
                const selected = selectedSlotIndex === index;
                return <div key={index} className="flex flex-col items-center min-w-0">
                    <button type="button" disabled={!isEditing} onClick={() => handleSlotClick(index)}
                        aria-pressed={selected} aria-label={`${index + 1}${t('challenge_score.suffix_order')} ${member.skill}%`}
                        className={`w-11 h-11 max-[375px]:w-9 max-[375px]:h-9 md:w-12 md:h-12 rounded-lg flex flex-col items-center justify-center shadow-sm border ${selected
                            ? 'bg-indigo-600 text-white border-indigo-600 ring-2 ring-indigo-200'
                            : isEditing ? 'bg-white text-indigo-700 border-indigo-300' : 'bg-white text-gray-700 border-gray-200'}`}>
                        <span className="font-bold text-sm max-[375px]:text-xs md:text-base leading-none">{member.skill}%</span>
                        {isEditing && <span className="mt-0.5 text-[8px] font-bold leading-none">{member.shortLabel}</span>}
                    </button>
                    <span className="text-[11px] md:text-xs text-gray-500 mt-1 whitespace-nowrap">{index + 1}{t('challenge_score.suffix_order')}</span>
                    <span className={`tabular-nums text-[11px] md:text-sm font-bold whitespace-nowrap ${gainClass}`}>{gainText(index)}</span>
                </div>;
            })}
            <div className="flex flex-col items-center min-w-0">
                <div className="w-11 h-11 max-[375px]:w-9 max-[375px]:h-9 md:w-12 md:h-12 rounded-lg flex items-center justify-center font-bold text-sm max-[375px]:text-xs md:text-base shadow-sm border bg-gray-100 text-gray-400 border-gray-200">
                    {calculationInput.skillLeader}%
                </div>
                <span className="text-[11px] md:text-xs text-gray-400 mt-1 whitespace-nowrap">{t('challenge_score.encore')}</span>
                <span className={`tabular-nums text-[11px] md:text-sm font-bold whitespace-nowrap ${gainClass}`}>{gainText(5)}</span>
            </div>
        </div>
        {isEditing && <p className="mt-2 text-center text-[11px] md:text-xs font-medium text-gray-500">{t('challenge_score.custom_order_help')}</p>}
    </div>;
}

// Ratio heading with a chart link; the viewer opens with skill ranges shaded.
function SkillRatioHeading({ songId, difficulty }) {
    const { t } = useTranslation();
    return <div className="mb-2 flex items-center justify-between gap-2">
        <h4 className="text-sm md:text-base font-bold text-gray-700">{t('challenge_score.skill_score_ratio')}</h4>
        <a href={chartViewerUrl(songId, difficulty)} target="_blank" rel="noopener noreferrer"
            className="shrink-0 inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] md:text-xs font-bold text-indigo-600 hover:bg-indigo-100 transition-colors">
            {t('challenge_score.view_chart')}
            <svg aria-hidden="true" viewBox="0 0 20 20" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M8 4H4v12h12v-4M11 3h6v6M17 3l-8 8" />
            </svg>
        </a>
    </div>;
}

function ChallengeScoreTab({ surveyData, setSurveyData }) {
    const { t, language } = useTranslation();
    const scoreRows = useRef(new Map());
    const skillPush = surveyData.skillPush === true;
    // Squeezing and dropping are opposite timing assumptions; the toggles exclude each other.
    const skillDrop = surveyData.skillDrop === true && !skillPush;
    // Initialize or read from surveyData
    // Using 'challengeDeck' to separate from 'autoDeck'
    const deck = useMemo(() => surveyData.challengeDeck || EMPTY_CHALLENGE_DECK, [surveyData.challengeDeck]);

    const updateDeck = (key, value) => {
        setSurveyData(prev => ({
            ...prev,
            challengeDeck: {
                ...prev.challengeDeck,
                [key]: value
            }
        }));
    };

    const { totalPower, skillLeader, skillMember2, skillMember3, skillMember4, skillMember5 } = deck;

    const [musicMetas, setMusicMetas] = useState(null);
    const [targetSongs, setTargetSongs] = useState(null);
    const [batchVariants, setBatchVariants] = useState(null);
    const variant = skillPush ? 'squeezed' : skillDrop ? 'dropped' : 'normal';
    // Meta coefficients have no drop variant; normal values stand in until note scores arrive.
    const metaVariant = skillDrop ? 'normal' : variant;
    // Detail rows also show squeeze and drop scores; normal takes the active mode's line.
    const alternatesFor = (noteResult, metaScores) => ALTERNATE_VARIANTS[variant].map(key => ({
        key, label: t(`challenge_score.variant_${key}`),
        max: noteResult?.[key]?.max ?? metaScores[key]?.max, min: noteResult?.[key]?.min ?? metaScores[key]?.min,
    }));
    const batchResults = batchVariants?.[metaVariant] ?? null;
    const [sortConfig, setSortConfig] = useState({ key: 'max', direction: 'desc' });
    const musicMetaLookup = useMemo(() => buildMusicMetaLookup(musicMetas), [musicMetas]);
    const songsById = useMemo(() => new Map(getSongOptionsSync().map(song => [Number(song.id), song])), []);

    // Search State
    const [isSearchOpen, setIsSearchOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [searchResults, setSearchResults] = useState([]);
    const [selectedSong, setSelectedSong] = useState(null);
    const [searchDifficulty, setSearchDifficulty] = useState('master');
    const [customVariants, setCustomResult] = useState(null);
    const customMetaResult = customVariants?.[metaVariant] ?? null;
    const searchContainerRef = useRef(null);
    const paginationContainerRef = useRef(null);
    const prevPaginationButtonRef = useRef(null);
    const nextPaginationButtonRef = useRef(null);
    const [isDropdownVisible, setIsDropdownVisible] = useState(false);

    useEffect(() => {
        let cancelled = false;
        getMusicMetas()
            .then(metas => {
                if (cancelled) return;
                setMusicMetas(metas);
                setTargetSongs({ normal: buildTopChallengeTargets(metas, false), squeezed: buildTopChallengeTargets(metas, true) });
            })
            .catch(error => {
                console.error('Failed to load music metas for challenge score tab', error);
                if (!cancelled) {
                    setMusicMetas([]);
                    setTargetSongs({ normal: [], squeezed: [] });
                }
            });
        return () => {
            cancelled = true;
        };
    }, []);

    // Click Outside Effect
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (searchContainerRef.current && !searchContainerRef.current.contains(event.target)) {
                setIsDropdownVisible(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Search Effect
    useEffect(() => {
        if (!searchQuery.trim()) {
            setSearchResults([]);
            return;
        }

        setSearchResults(searchSongOptionsSync(searchQuery, language, 5));
        setIsDropdownVisible(true);
    }, [searchQuery, language]);

    const handleSelectSong = (song) => {
        setSelectedSong(song);
        setSearchQuery(getSongDisplayName(song, language));
        setSearchResults([]);
        setCustomResult(null);
    };

    useEffect(() => {
        if (!selectedSong || !musicMetas) { setCustomResult(null); return; }
        const musicMeta = musicMetaLookup.get(`${Number(selectedSong.id)}:${searchDifficulty}`);
        if (!musicMeta) { setCustomResult(null); return; }
        const variants = {};
        for (const pushed of [false, true]) {
            const input = {
                songId: selectedSong.id, difficulty: searchDifficulty,
                totalPower: Number(deck.totalPower || DEFAULT_CHALLENGE_DECK.totalPower),
                skillLeader: Number(deck.skillLeader || '140'),
                skillMember2: Number(deck.skillMember2 || '120'),
                skillMember3: Number(deck.skillMember3 || '100'),
                skillMember4: Number(deck.skillMember4 || '100'),
                skillMember5: Number(deck.skillMember5 || '100'),
                musicMeta, skillPush: pushed,
            };
            try {
                const res = calculateScoreRange(input, LiveType.SOLO);
                if (res) variants[pushed ? 'squeezed' : 'normal'] = {
                    ...res, calculationInput: input, songName: getSongDisplayName(selectedSong, language),
                    songId: selectedSong.id, difficulty: searchDifficulty, mv: selectedSong.mv,
                };
            } catch (error) { console.error(error); }
        }
        setCustomResult(variants);
    }, [selectedSong, searchDifficulty, deck, language, musicMetas, musicMetaLookup]);


    // Ensure default data exists
    useEffect(() => {
        if (!surveyData.challengeDeck) {
            setSurveyData(prev => ({
                ...prev,
                challengeDeck: {
                    ...EMPTY_CHALLENGE_DECK
                }
            }));
        }
    }, [surveyData.challengeDeck, setSurveyData]);

    // Prepare both top-100 lists once per deck. Toggling only selects a cached variant.
    useEffect(() => {
        if (!targetSongs || !musicMetas) { setBatchVariants(null); return; }
        const variants = {};
        for (const pushed of [false, true]) {
            const variantKey = pushed ? 'squeezed' : 'normal';
            const results = [];
            targetSongs[variantKey].forEach(target => {
                const song = songsById.get(target.id);
                const musicMeta = musicMetaLookup.get(`${Number(target.id)}:${target.difficulty}`);
                if (!song || !musicMeta) return;
                const input = {
                    songId: target.id, difficulty: target.difficulty,
                    totalPower: Number(totalPower || DEFAULT_CHALLENGE_DECK.totalPower),
                    skillLeader: Number(skillLeader || '140'), skillMember2: Number(skillMember2 || '120'),
                    skillMember3: Number(skillMember3 || '100'), skillMember4: Number(skillMember4 || '100'),
                    skillMember5: Number(skillMember5 || '100'), musicMeta, skillPush: pushed,
                };
                try {
                    const res = calculateScoreRange(input, LiveType.SOLO);
                    const opposite = calculateScoreRange({ ...input, skillPush: !pushed }, LiveType.SOLO);
                    if (res) results.push({ ...res, alternateMin: opposite?.min, alternateMax: opposite?.max, calculationInput: input,
                        songName: getSongDisplayName(song, language), songId: song.id,
                        difficulty: target.difficulty, level: target.level, mv: song.mv,
                        referenceMax: target.referenceMax });
                } catch (error) { console.error(`Failed to calculate for ${song.name}`, error); }
            });
            results.sort((a, b) => b.max - a.max || Number(a.songId) - Number(b.songId));
            variants[variantKey] = results.slice(0, CHALLENGE_DISPLAY_LIMIT);
        }
        setBatchVariants(variants);
    }, [targetSongs, musicMetas, musicMetaLookup, songsById, totalPower, skillLeader,
        skillMember2, skillMember3, skillMember4, skillMember5, language]);

    const handleSort = (key) => {
        let direction = 'asc';
        if (sortConfig.key === key && sortConfig.direction === 'asc') {
            direction = 'desc';
        }
        setSortConfig({ key, direction });
    };

    const [expandedRow, setExpandedRow] = useState(null);

    const handleRowClick = (id) => {
        setExpandedRow(expandedRow === id ? null : id);
    };

    const sortedBatchResults = useMemo(() => {
        if (!batchResults) return null;

        return [...batchResults].sort((a, b) => {
            let aValue = 0;
            let bValue = 0;

            if (sortConfig.key === 'songName') {
                aValue = a.songName;
                bValue = b.songName;
            } else if (sortConfig.key === 'min') {
                aValue = a.min;
                bValue = b.min;
            } else if (sortConfig.key === 'max') {
                aValue = a.max;
                bValue = b.max;
            }

            if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
            if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
            return 0;
        });
    }, [batchResults, sortConfig]);

    const [currentPage, setCurrentPage] = useState(1);
    const [maxPaginationItems, setMaxPaginationItems] = useState(7);
    const itemsPerPage = 10;

    const currentItems = useMemo(() => {
        if (!sortedBatchResults) return [];
        const indexOfLastItem = currentPage * itemsPerPage;
        const indexOfFirstItem = indexOfLastItem - itemsPerPage;
        return sortedBatchResults.slice(indexOfFirstItem, indexOfLastItem);
    }, [sortedBatchResults, currentPage]);

    const noteRows = useMemo(() => {
        const rows = [...Object.values(customVariants || {}), ...Object.values(batchVariants || {}).flat()];
        return [...new Map(rows.map(row => [`${row.songId}-${row.difficulty}`, {
            key: `${row.songId}-${row.difficulty}`,
            input: { ...row.calculationInput, skillPush: false, precomputeSkillPush: true, precomputeSkillDrop: true },
        }])).values()];
    }, [batchVariants, customVariants]);
    const visibleKeys = [...(customMetaResult ? [`${customMetaResult.songId}-${customMetaResult.difficulty}`] : []),
        ...currentItems.map(row => `${row.songId}-${row.difficulty}`)];
    const noteVariants = useProgressiveNoteScores(noteRows, visibleKeys);
    const noteResults = useMemo(() => Object.fromEntries(Object.entries(noteVariants)
        .map(([key, result]) => [key, result[variant] ?? result])), [noteVariants, variant]);

    const customResult = customMetaResult ? { ...customMetaResult,
        ...noteResults[`${customMetaResult.songId}-${customMetaResult.difficulty}`] } : null;
    const customAlternates = customMetaResult ? alternatesFor(
        noteVariants[`${customMetaResult.songId}-${customMetaResult.difficulty}`], customVariants) : null;

    const totalPages = sortedBatchResults ? Math.ceil(sortedBatchResults.length / itemsPerPage) : 0;
    const paginationItems = useMemo(
        () => buildPaginationItems(currentPage, totalPages, maxPaginationItems),
        [currentPage, totalPages, maxPaginationItems]
    );

    useEffect(() => {
        if (totalPages <= 1) return undefined;

        let animationFrameId = null;

        const updateMaxPaginationItems = () => {
            const container = paginationContainerRef.current;
            if (!container) return;

            const prevWidth = prevPaginationButtonRef.current?.offsetWidth || 48;
            const nextWidth = nextPaginationButtonRef.current?.offsetWidth || 48;
            const groupGaps = 16;
            const pageSlotWidth = 36;
            const availableWidth = container.clientWidth - prevWidth - nextWidth - groupGaps - 8;
            const nextMaxItems = Math.max(5, Math.min(totalPages, Math.floor(availableWidth / pageSlotWidth)));

            setMaxPaginationItems(prev => (prev === nextMaxItems ? prev : nextMaxItems));
        };

        const scheduleUpdate = () => {
            if (animationFrameId) cancelAnimationFrame(animationFrameId);
            animationFrameId = requestAnimationFrame(updateMaxPaginationItems);
        };

        scheduleUpdate();
        window.addEventListener('resize', scheduleUpdate);

        const resizeObserver = 'ResizeObserver' in window ? new ResizeObserver(scheduleUpdate) : null;
        if (resizeObserver && paginationContainerRef.current) {
            resizeObserver.observe(paginationContainerRef.current);
        }

        return () => {
            if (animationFrameId) cancelAnimationFrame(animationFrameId);
            window.removeEventListener('resize', scheduleUpdate);
            if (resizeObserver) resizeObserver.disconnect();
        };
    }, [totalPages, language]);

    const handlePageChange = (pageNumber) => {
        setCurrentPage(pageNumber);
    };

    return (
        <div id="challenge-score-tab-content">
            <InputTableWrapper>
                <InputRow
                    label={t('challenge_score.total_power')}
                    value={totalPower}
                    placeholder={String(DEFAULT_CHALLENGE_DECK.totalPower)}
                    onChange={(e) => {
                        let val = parseInt(e.target.value) || 0;
                        if (val > 550000) {
                            val = 550000;
                        }
                        updateDeck('totalPower', val > 0 ? val : '');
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
                />
                <SectionHeaderRow label={t('challenge_score.member_skills')} />
                <InputRow
                    label={t('challenge_score.leader')}
                    value={skillLeader}
                    placeholder="140"
                    onChange={(e) => {
                        let val = parseInt(e.target.value) || 0;
                        if (val > 160) val = 160;
                        updateDeck('skillLeader', val > 0 ? val : '');
                    }}
                />
                {[
                    { label: t('challenge_score.member_2'), val: skillMember2, key: 'skillMember2', placeholder: '120' },
                    { label: t('challenge_score.member_3'), val: skillMember3, key: 'skillMember3', placeholder: '100' },
                    { label: t('challenge_score.member_4'), val: skillMember4, key: 'skillMember4', placeholder: '100' },
                    { label: t('challenge_score.member_5'), val: skillMember5, key: 'skillMember5', placeholder: '100' },
                ].map((m, i) => (
                    <InputRow
                        key={i}
                        label={m.label}
                        value={m.val}
                        placeholder={m.placeholder}
                        onChange={(e) => {
                            let val = parseInt(e.target.value) || 0;
                            if (val > 160) val = 160;
                            updateDeck(m.key, val > 0 ? val : '');
                        }}
                    />
                ))}
            </InputTableWrapper>
            <div className="text-xs text-gray-500 text-center" dangerouslySetInnerHTML={{ __html: t('challenge_score.description') }}>
            </div>

            <div className="flex flex-col items-center justify-center mt-4 mb-4">
                <div className="mb-3 skill-push-control-group">
                    <SkillPushControl checked={skillPush} help={false}
                        onChange={value => setSurveyData(prev => ({ ...prev, skillPush: value, ...(value ? { skillDrop: false } : {}) }))} />
                    <SkillPushControl checked={skillDrop} showDropGuide label={t('power.skill_drop')}
                        onChange={value => setSurveyData(prev => ({ ...prev, skillDrop: value, ...(value ? { skillPush: false } : {}) }))} />
                </div>
                <div className="text-[11px] font-bold text-indigo-500 mb-3 animate-pulse-slow">
                    {t('challenge_score.click_guide')}
                </div>
                <h3 className="text-2xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-pink-500 to-purple-600">
                    {t('challenge_score.title')}
                </h3>
            </div>

            {/* Search Bar */}
            <div className={`transition-all duration-300 ${isSearchOpen ? 'max-h-40 opacity-100 mb-4 overflow-visible' : 'max-h-0 opacity-0 overflow-hidden'}`}>
                <div ref={searchContainerRef} className="challenge-score-search-panel bg-white rounded-xl shadow-sm border border-indigo-100 p-4 mx-4">
                    <div className="flex gap-2">
                        <div className="relative flex-1">
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => {
                                    setSearchQuery(e.target.value);
                                    if (!e.target.value) setSelectedSong(null);
                                }}
                                onFocus={() => setIsDropdownVisible(true)}
                                placeholder={t('challenge_score.song_name')}
                                className="w-full px-4 py-2 rounded-lg border border-gray-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition-all"
                            />
                            {/* Autocomplete Dropdown */}
                            {searchResults.length > 0 && isDropdownVisible && (
                                <div className="challenge-score-search-menu absolute top-full left-0 right-0 mt-1 bg-white rounded-lg shadow-xl border border-gray-100 z-[100] max-h-60 overflow-y-auto">
                                    {searchResults.map((song) => (
                                        <div
                                            key={song.id}
                                            onClick={() => handleSelectSong(song)}
                                            className={`challenge-score-search-option px-4 hover:bg-indigo-50 cursor-pointer transition-colors border-b border-gray-50 last:border-none ${language === 'ko'
                                                ? 'py-1.5 flex flex-col justify-center items-start'
                                                : 'py-3 flex justify-between items-center'
                                                }`}
                                        >
                                            <span className="font-medium text-gray-700 truncate w-full">
                                                {getSongDisplayName(song, language)}
                                            </span>
                                            {language === 'ko' && (
                                                <span className="text-[10px] text-gray-400 truncate w-full -mt-0.5">
                                                    {song.title_jp}
                                                </span>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                        <CustomSelectDropdown
                            value={searchDifficulty}
                            onChange={setSearchDifficulty}
                            ariaLabel={t('challenge_score.difficulty') || 'Difficulty'}
                            buttonClassName="!h-10 !rounded-lg !border-gray-200 !px-7 !text-sm !font-medium !text-gray-700"
                            options={[
                                { value: 'easy', label: 'EASY' },
                                { value: 'normal', label: 'NORMAL' },
                                { value: 'hard', label: 'HARD' },
                                { value: 'expert', label: 'EXPERT' },
                                { value: 'master', label: 'MASTER' },
                                { value: 'append', label: 'APPEND' },
                            ]}
                        />
                    </div>
                </div>
            </div>

            {/* Custom Search Result */}
            {customResult && (
                <div className="w-full mb-6 px-4 animate-fade-in-up">
                    <div className="challenge-score-custom-result bg-indigo-50 rounded-xl border border-indigo-200 overflow-hidden shadow-sm">
                        <div className="challenge-score-custom-result-header px-4 py-2 bg-indigo-100 border-b border-indigo-200 flex justify-between items-center">
                            <span className="font-bold text-indigo-700 text-sm">SEARCH RESULT</span>
                            <button onClick={() => { setCustomResult(null); setSelectedSong(null); setSearchQuery(''); }} className="text-indigo-400 hover:text-indigo-600">
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                                    <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                                </svg>
                            </button>
                        </div>
                        {/* Reuse Row Structure for Custom Result */}
                        <div className="challenge-score-custom-result-body bg-white">
                            <table className="w-full text-left">
                                <tbody>
                                    <tr
                                        ref={node => { if (node) scoreRows.current.set('custom-result', node); else scoreRows.current.delete('custom-result'); }}
                                        className="cursor-pointer"
                                        onClick={() => handleRowClick('custom-result')}
                                    >
                                        <td className="px-4 py-4 font-bold text-gray-800 text-center">
                                            <div className="flex items-center justify-center gap-2">
                                                {customResult.songName}
                                                {customResult.mv === 3 && (
                                                    <span className="shrink-0 inline-flex items-center justify-center px-1 py-[1px] rounded text-[9px] font-bold border border-yellow-400 text-yellow-400 bg-slate-700 leading-none select-none">
                                                        3D
                                                    </span>
                                                )}
                                                <span
                                                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide ${customResult.difficulty === 'master' || customResult.difficulty === 'append' || customResult.difficulty === 'expert' ? '' : 'bg-gray-100 text-gray-600 border border-gray-200 shadow-sm'
                                                        }`}
                                                    style={
                                                        customResult.difficulty === 'master' ? { backgroundColor: '#cc33ff', color: '#FFFFFF' } :
                                                            customResult.difficulty === 'append' ? { background: 'linear-gradient(to bottom right, #ad92fd, #fe7bde)', color: '#FFFFFF' } :
                                                                customResult.difficulty === 'expert' ? { backgroundColor: '#ff4477', color: '#FFFFFF' } :
                                                                    customResult.difficulty === 'hard' ? { border: '2px solid #ffcc00', backgroundColor: '#ffcc00', color: '#FFFFFF' } :
                                                                        customResult.difficulty === 'normal' ? { border: '2px solid #33ccff', backgroundColor: '#33ccff', color: '#FFFFFF' } :
                                                                            customResult.difficulty === 'easy' ? { border: '2px solid #13d675', backgroundColor: '#13d675', color: '#FFFFFF' } : {}
                                                    }
                                                >
                                                    {customResult.difficulty === 'master' ? 'MAS' : customResult.difficulty === 'append' ? 'APD' : customResult.difficulty === 'expert' ? ' EX ' : customResult.difficulty}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="px-4 py-4 text-center">
                                            <span className="tabular-nums text-pink-500 text-base md:text-xl font-black tracking-tight">{customResult.max.toLocaleString()}</span>
                                            {!customResult.noteCalculated && <div className="text-[11px] text-gray-500">{t(customResult.noteError ? 'power.note_failed_meta' : 'power.note_pending_meta')}</div>}
                                        </td>
                                        <td className="px-4 py-4 text-center">
                                            <span className="tabular-nums text-blue-500 text-base md:text-xl font-bold tracking-tight">{customResult.min.toLocaleString()}</span>
                                        </td>
                                    </tr>
                                </tbody>
                            </table>
                            {expandedRow === 'custom-result' && (
                                <div className="bg-gray-50 border-t border-gray-100 p-4">
                                    {/* Details (Copy of row details) */}
                                    <div className="flex flex-col gap-6 max-w-[calc(100vw-60px)] md:max-w-none mx-auto">
                                        <SkillOrderEditor
                                            result={customResult}
                                            calculationInput={customResult.calculationInput} variant={variant}
                                            alternates={customAlternates}
                                            scoreRows={scoreRows} rowKey="custom-result"
                                        />

                                        {/* Skill Coefficients Graph (Horizontal Stacked Bar) */}
                                        <div>
                                            <SkillRatioHeading songId={customResult.songId} difficulty={customResult.difficulty} />
                                            {(() => {
                                                const targetCoeffs = customResult.skillCoeffs.slice(0, 5);
                                                const totalCoeff = targetCoeffs.reduce((a, b) => a + b, 0);
                                                const colors = [
                                                    'bg-red-400',
                                                    'bg-orange-400',
                                                    'bg-yellow-400',
                                                    'bg-green-400',
                                                    'bg-blue-400'
                                                ];

                                                const segments = targetCoeffs.map((coeff, i) => ({
                                                    widthPercent: (coeff / totalCoeff) * 100,
                                                    color: colors[i],
                                                    label: `${i + 1}${t('challenge_score.suffix_order')}`,
                                                    coeff: coeff
                                                }));

                                                return (
                                                    <div className="w-full">
                                                        {/* Bar Graph */}
                                                        <div className="w-full h-8 flex rounded-lg overflow-hidden shadow-sm">
                                                            {segments.map((seg, i) => (
                                                                <div
                                                                    key={i}
                                                                    className={`${seg.color} h-full flex items-center justify-center text-white text-[11px] md:text-xs font-bold relative group/segment`}
                                                                    style={{ width: `${seg.widthPercent}%` }}
                                                                >
                                                                    <span className="drop-shadow-md">{Math.round(seg.widthPercent)}%</span>
                                                                    {/* Tooltip */}
                                                                    <div className="opacity-0 group-hover/segment:opacity-100 absolute -top-8 left-1/2 -translate-x-1/2 bg-gray-800 text-white text-[10px] px-2 py-1 rounded pointer-events-none transition-opacity whitespace-nowrap z-10">
                                                                        {seg.label}: {(seg.coeff * 100).toFixed(1)}%
                                                                    </div>
                                                                </div>
                                                            ))}
                                                        </div>
                                                        {/* Labels below graph */}
                                                        <div className="w-full flex mt-1">
                                                            {segments.map((seg, i) => (
                                                                <div
                                                                    key={i}
                                                                    className="text-center text-[11px] md:text-xs text-gray-500 font-medium truncate px-0.5"
                                                                    style={{ width: `${seg.widthPercent}%` }}
                                                                >
                                                                    {seg.label}
                                                                </div>
                                                            ))}
                                                        </div>
                                                    </div>
                                                );
                                            })()}
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Batch Calculation Results */}
            {sortedBatchResults && (
                <div className="w-full mt-4">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="bg-white text-gray-600 text-[11px] md:text-sm uppercase tracking-wider border-b border-gray-200">
                                    <th className={`challenge-score-search-toggle w-10 md:w-12 px-1 py-2 md:p-4 font-bold cursor-pointer hover:bg-gray-50 hover:text-indigo-600 transition-colors text-center select-none ${isSearchOpen ? 'is-active' : ''}`} onClick={() => setIsSearchOpen(!isSearchOpen)}>
                                        <div className="flex items-center justify-center">
                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                                            </svg>
                                        </div>
                                    </th>
                                    <th className="px-1 py-2 md:p-4 font-bold cursor-pointer hover:text-gray-900 transition-colors text-center select-none group" onClick={() => handleSort('songName')}>
                                        <div className="flex items-center justify-center gap-1 md:gap-2">
                                            {t('challenge_score.song_name')}
                                            <span className={`transition-opacity duration-200 ${sortConfig.key === 'songName' ? 'opacity-100 text-pink-500' : 'opacity-0 group-hover:opacity-50'}`}>
                                                {sortConfig.direction === 'asc' ? '▲' : '▼'}
                                            </span>
                                        </div>
                                    </th>
                                    <th className="px-1 py-2 md:p-4 font-bold cursor-pointer hover:text-gray-900 transition-colors text-center select-none group" onClick={() => handleSort('max')}>
                                        <div className="flex items-center justify-center gap-1 md:gap-2">
                                            {t('challenge_score.max_score')}
                                            <span className={`transition-opacity duration-200 ${sortConfig.key === 'max' ? 'opacity-100 text-pink-500' : 'opacity-0 group-hover:opacity-50'}`}>
                                                {sortConfig.direction === 'asc' ? '▲' : '▼'}
                                            </span>
                                        </div>
                                    </th>
                                    <th className="px-1 py-2 md:p-4 font-bold cursor-pointer hover:text-gray-900 transition-colors text-center select-none group" onClick={() => handleSort('min')}>
                                        <div className="flex items-center justify-center gap-1 md:gap-2">
                                            {t('challenge_score.min_score')}
                                            <span className={`transition-opacity duration-200 ${sortConfig.key === 'min' ? 'opacity-100 text-blue-500' : 'opacity-0 group-hover:opacity-50'}`}>
                                                {sortConfig.direction === 'asc' ? '▲' : '▼'}
                                            </span>
                                        </div>
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {currentItems.map((metaResult) => {
                                    const res = { ...metaResult, ...noteResults[`${metaResult.songId}-${metaResult.difficulty}`] };
                                    // Meta rows carry their own variant plus the squeezed/normal counterpart.
                                    const own = { max: metaResult.max, min: metaResult.min };
                                    const counterpart = { max: metaResult.alternateMax, min: metaResult.alternateMin };
                                    const alternates = alternatesFor(noteVariants[`${metaResult.songId}-${metaResult.difficulty}`],
                                        metaVariant === 'squeezed' ? { squeezed: own, normal: counterpart } : { normal: own, squeezed: counterpart });
                                    const rowId = `${res.songId}-${res.difficulty}`;
                                    const isExpanded = expandedRow === rowId;

                                    return (
                                        <React.Fragment key={rowId}>
                                            <tr
                                                ref={node => { if (node) scoreRows.current.set(rowId, node); else scoreRows.current.delete(rowId); }}
                                                className={`hover:bg-gray-50 transition-colors duration-200 group/row cursor-pointer ${isExpanded ? 'bg-gray-50' : ''}`}
                                                onClick={() => handleRowClick(rowId)}
                                            >
                                                <td className="px-1 py-4 md:p-4 text-center text-gray-400">
                                                    {isExpanded ? (
                                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mx-auto text-pink-500" viewBox="0 0 20 20" fill="currentColor">
                                                            <path fillRule="evenodd" d="M14.707 12.707a1 1 0 01-1.414 0L10 9.414l-3.293 3.293a1 1 0 01-1.414-1.414l4-4a1 1 0 011.414 0l4 4a1 1 0 010 1.414z" clipRule="evenodd" />
                                                        </svg>
                                                    ) : (
                                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mx-auto" viewBox="0 0 20 20" fill="currentColor">
                                                            <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
                                                        </svg>
                                                    )}
                                                </td>
                                                <td className="px-1 py-4 md:p-4 font-bold text-gray-800 group-hover/row:text-pink-600 transition-colors text-sm md:text-lg text-center">
                                                    <div className="flex items-center justify-center gap-1 md:gap-2">
                                                        {res.songName}
                                                        {res.mv === 3 && (
                                                            <span className="shrink-0 inline-flex items-center justify-center px-1 py-[1px] rounded text-[9px] font-bold border border-yellow-400 text-yellow-400 bg-slate-700 leading-none select-none">
                                                                3D
                                                            </span>
                                                        )}
                                                        <span
                                                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide ${res.difficulty === 'master' || res.difficulty === 'append' || res.difficulty === 'expert' ? '' : 'bg-gray-100 text-gray-600 border border-gray-200 shadow-sm'
                                                                }`}
                                                            style={
                                                                res.difficulty === 'master' ? {
                                                                    backgroundColor: '#cc33ff',
                                                                    color: '#FFFFFF',
                                                                } : res.difficulty === 'append' ? {
                                                                    background: 'linear-gradient(to bottom right, #ad92fd, #fe7bde)',
                                                                    color: '#FFFFFF',
                                                                } : res.difficulty === 'expert' ? {
                                                                    backgroundColor: '#ff4477',
                                                                    color: '#FFFFFF',
                                                                } : res.difficulty === 'hard' ? {
                                                                    border: '2px solid #ffcc00',
                                                                    backgroundColor: '#ffcc00',
                                                                    color: '#FFFFFF',
                                                                } : res.difficulty === 'normal' ? {
                                                                    border: '2px solid #33ccff',
                                                                    backgroundColor: '#33ccff',
                                                                    color: '#FFFFFF',
                                                                } : res.difficulty === 'easy' ? {
                                                                    border: '2px solid #13d675',
                                                                    backgroundColor: '#13d675',
                                                                    color: '#FFFFFF',
                                                                } : {}
                                                            }
                                                        >
                                                            {res.difficulty === 'master' ? 'MAS' : res.difficulty === 'append' ? 'APD' : res.difficulty === 'expert' ? ' EX ' : res.difficulty}
                                                        </span>
                                                    </div>
                                                </td>
                                                <td className="px-1 py-4 md:p-4 text-center">
                                                    <div className="flex flex-col items-center">
                                                        <span className="tabular-nums text-pink-500 text-base md:text-xl font-black tracking-tight group-hover/row:text-pink-600 transition-colors">
                                                            {res.max.toLocaleString()}
                                                        </span>
                                                        {!res.noteCalculated && <span className="text-[11px] text-gray-500">{t(res.noteError ? 'power.note_failed_meta' : 'power.note_pending_meta')}</span>}
                                                    </div>
                                                </td>
                                                <td className="px-1 py-4 md:p-4 text-center">
                                                    <div className="flex flex-col items-center">
                                                        <span className="tabular-nums text-blue-500 text-base md:text-xl font-bold tracking-tight group-hover/row:text-blue-600 transition-colors">
                                                            {res.min.toLocaleString()}
                                                        </span>
                                                    </div>
                                                </td>
                                            </tr>
                                            {isExpanded && (
                                                <tr className="bg-gray-50">
                                                    <td colSpan="4" className="p-2 md:p-4 border-t border-gray-100">
                                                        <div className="flex flex-col gap-6 max-w-[calc(100vw-60px)] md:max-w-none mx-auto">
                                                            {/* Optimal Skill Order */}
                                                            <SkillOrderEditor
                                                                result={res}
                                                                calculationInput={res.calculationInput} variant={variant}
                                                                alternates={alternates}
                                                                scoreRows={scoreRows} rowKey={rowId}
                                                            />

                                                            {/* Skill Coefficients Graph (Horizontal Stacked Bar) */}
                                                            <div>
                                                                <SkillRatioHeading songId={res.songId} difficulty={res.difficulty} />
                                                                {(() => {
                                                                    const targetCoeffs = res.skillCoeffs.slice(0, 5);
                                                                    const totalCoeff = targetCoeffs.reduce((a, b) => a + b, 0);
                                                                    const colors = [
                                                                        'bg-red-400',
                                                                        'bg-orange-400',
                                                                        'bg-yellow-400',
                                                                        'bg-green-400',
                                                                        'bg-blue-400'
                                                                    ];

                                                                    const segments = targetCoeffs.map((coeff, i) => ({
                                                                        widthPercent: (coeff / totalCoeff) * 100,
                                                                        color: colors[i],
                                                                        label: `${i + 1}${t('challenge_score.suffix_order')}`,
                                                                        coeff: coeff
                                                                    }));

                                                                    return (
                                                                        <div className="w-full">
                                                                            {/* Bar Graph */}
                                                                            <div className="w-full h-8 flex rounded-lg overflow-hidden shadow-sm">
                                                                                {segments.map((seg, i) => (
                                                                                    <div
                                                                                        key={i}
                                                                                        className={`${seg.color} h-full flex items-center justify-center text-white text-[11px] md:text-xs font-bold relative group/segment`}
                                                                                        style={{ width: `${seg.widthPercent}%` }}
                                                                                    >
                                                                                        <span className="drop-shadow-md">{Math.round(seg.widthPercent)}%</span>
                                                                                        {/* Tooltip */}
                                                                                        <div className="opacity-0 group-hover/segment:opacity-100 absolute -top-8 left-1/2 -translate-x-1/2 bg-gray-800 text-white text-[10px] px-2 py-1 rounded pointer-events-none transition-opacity whitespace-nowrap z-10">
                                                                                            {seg.label}: {(seg.coeff * 100).toFixed(1)}%
                                                                                        </div>
                                                                                    </div>
                                                                                ))}
                                                                            </div>
                                                                            {/* Labels below graph */}
                                                                            <div className="w-full flex mt-1">
                                                                                {segments.map((seg, i) => (
                                                                                    <div
                                                                                        key={i}
                                                                                        className="text-center text-[11px] md:text-xs text-gray-500 font-medium truncate px-0.5"
                                                                                        style={{ width: `${seg.widthPercent}%` }}
                                                                                    >
                                                                                        {seg.label}
                                                                                    </div>
                                                                                ))}
                                                                            </div>
                                                                        </div>
                                                                    );
                                                                })()}
                                                            </div>
                                                        </div>
                                                    </td>
                                                </tr>
                                            )}
                                        </React.Fragment>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                    {/* Pagination Controls */}
                    {totalPages > 1 && (
                        <div ref={paginationContainerRef} className="flex w-full max-w-full justify-center items-center gap-2 mt-6 mb-4 overflow-hidden px-1">
                            <button
                                ref={prevPaginationButtonRef}
                                onClick={() => handlePageChange(currentPage - 1)}
                                disabled={currentPage === 1}
                                className="shrink-0 whitespace-nowrap px-2 sm:px-3 py-1 rounded-md bg-white border border-gray-200 text-gray-600 text-xs sm:text-sm font-medium hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                            >
                                {t('challenge_score.prev')}
                            </button>
                            <div className="flex min-w-0 shrink gap-1">
                                {paginationItems.map((item) => {
                                    if (typeof item !== 'number') {
                                        return (
                                            <span
                                                key={item.key}
                                                className="w-8 h-8 shrink-0 flex items-center justify-center rounded-md text-sm font-bold text-gray-400"
                                            >
                                                ...
                                            </span>
                                        );
                                    }

                                    return (
                                        <button
                                            key={item}
                                            onClick={() => handlePageChange(item)}
                                            className={`w-8 h-8 shrink-0 rounded-md text-sm font-bold transition-all duration-200 ${currentPage === item
                                                ? 'bg-blue-500 text-white shadow-md scale-105'
                                                : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50 hover:border-blue-200'
                                                }`}
                                        >
                                            {item}
                                        </button>
                                    );
                                })}
                            </div>
                            <button
                                ref={nextPaginationButtonRef}
                                onClick={() => handlePageChange(currentPage + 1)}
                                disabled={currentPage === totalPages}
                                className="shrink-0 whitespace-nowrap px-2 sm:px-3 py-1 rounded-md bg-white border border-gray-200 text-gray-600 text-xs sm:text-sm font-medium hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                            >
                                {t('challenge_score.next')}
                            </button>
                        </div>
                    )}
                </div>
            )}

            <div className="mt-6 text-center text-lg">
                <span style={{ fontWeight: 'bold' }}>
                    <a target="_blank" rel="noopener noreferrer" href={language === 'ko' ? "https://docs.google.com/spreadsheets/d/1YXidERD1mm3LPxvqU7ZLfXZz4AyFzsJ0Id9kcWMXsGg/edit?usp=sharing" : "https://3-3.dev/sekai/top-deck"} className="text-blue-500 hover:underline">
                        {t('challenge_score.theory_deck_link')}
                    </a>
                </span>
                <br />
                <span style={{ fontWeight: 'bold' }}>
                    <a target="_blank" rel="noopener noreferrer" href="https://youtu.be/Vj1XXx1uemQ" className="text-blue-500 hover:underline">
                        {t('challenge_score.high_score_link')}
                    </a>
                </span>
                <br /><br />
            </div>
        </div>
    );
}

export default ChallengeScoreTab;
