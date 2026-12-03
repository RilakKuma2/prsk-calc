// Adapted from sekai-statics/src/components/CardFilterBar.tsx for the calculator.
import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import SmartImage from './SmartImage';
import { characterMapping } from '../characterMapping';
import SongDualRangeSlider from './SongDualRangeSlider';
import { unitLogos } from '../metadata';
import { useEventDeckText } from '../i18n';
const CardFilterBar = ({ selectedChars = [], setSelectedChars, selectedUnits = [], setSelectedUnits = null, selectedTypes = [], setSelectedTypes = null, selectedRarities = [], setSelectedRarities = null, selectedSkills = [], setSelectedSkills = null, selectedAttributes = [], setSelectedAttributes = null, startDate = '', setStartDate = null, endDate = '', setEndDate = null, showDateFilter = false, filterOptions = {}, hideRarity = false, onReset = null, dateRange = null, popupContainer = null, characterOnly = false, characterAttributeOnly = false, unitOnly = false, singleCharacter = false, characterLabel: suppliedCharacterLabel, disabledCharacters = [] }) => {
    const { tr, name: displayName } = useEventDeckText();
    const characterLabel = suppliedCharacterLabel || tr('캐릭터');
    const { RARITIES, TYPES, SKILLS, ATTRIBUTES, UNITS } = filterOptions;
    const [activeFilter, setActiveFilter] = useState(null);
    const [showVSOptions, setShowVSOptions] = useState(false);
    const vsUnit = 'バーチャル・シンガー';
    const hasVSSelection = selectedUnits.includes(vsUnit) || selectedUnits.includes('original_vs');
    const selectVSOption = (value) => {
        const otherUnits = selectedUnits.filter(unit => unit !== vsUnit && unit !== 'original_vs');
        setSelectedUnits(selectedUnits.includes(value) ? otherUnits : [...otherUnits, value]);
    };
    const [popupPosition, setPopupPosition] = useState({ left: 0, top: 0 });
    const anchorRefs = useRef({});
    const popupRef = useRef(null);
    const unitPopupId = useId();
    // A ref also works when the filter mounts inside a dialog before its DOM
    // node exists. Opening the popup reads the now-mounted container.
    const popupRoot = popupContainer && 'current' in popupContainer ? popupContainer.current : popupContainer;
    const clampPopupToViewport = useCallback(() => {
        if (!activeFilter || typeof window === 'undefined')
            return;
        const anchor = anchorRefs.current[activeFilter];
        const popup = popupRef.current;
        if (!anchor || !popup)
            return;
        if (popupRoot) {
            // Local layout coordinates preserve placement inside a scaled/rotated modal.
            let left = 0, top = anchor.offsetHeight + 4;
            let node = anchor;
            while (node && node !== popupRoot) {
                left += node.offsetLeft;
                top += node.offsetTop;
                node = node.offsetParent;
            }
            for (let parent = anchor.parentElement; parent && parent !== popupRoot; parent = parent.parentElement) {
                left -= parent.scrollLeft;
                top -= parent.scrollTop;
            }
            left = Math.max(8, Math.min(left, popupRoot.clientWidth - popup.offsetWidth - 8));
            top = Math.max(8, Math.min(top, popupRoot.clientHeight - popup.offsetHeight - 8));
            setPopupPosition(prev => prev.left === left && prev.top === top ? prev : { left, top });
            return;
        }
        const viewportWidth = window.visualViewport?.width || window.innerWidth || document.documentElement.clientWidth;
        const scrollLeft = window.scrollX || window.pageXOffset || 0;
        const scrollTop = window.scrollY || window.pageYOffset || 0;
        const viewportLeft = scrollLeft + 8;
        const viewportRight = scrollLeft + viewportWidth - 8;
        const anchorRect = anchor.getBoundingClientRect();
        const popupRect = popup.getBoundingClientRect();
        let left = scrollLeft + anchorRect.left;
        const top = scrollTop + anchorRect.bottom + 4;
        if (left + popupRect.width > viewportRight) {
            left = viewportRight - popupRect.width;
        }
        if (left < viewportLeft) {
            left = viewportLeft;
        }
        setPopupPosition(prev => {
            const next = { left: Math.round(left), top: Math.round(top) };
            return Math.abs(prev.left - next.left) < 1 && Math.abs(prev.top - next.top) < 1 ? prev : next;
        });
    }, [activeFilter, popupRoot]);
    useLayoutEffect(() => {
        clampPopupToViewport();
    }, [clampPopupToViewport]);
    useEffect(() => {
        if (unitOnly && activeFilter === 'unit') {
            const popup = popupRef.current;
            (popup?.querySelector('button[aria-pressed="true"]') || popup?.querySelector('button[aria-pressed]'))
                ?.focus({ preventScroll: true });
        }
    }, [activeFilter, unitOnly]);
    useEffect(() => {
        if (!activeFilter)
            return;
        const handlePointerDownOutside = (e) => {
            const target = e.target;
            if (!target)
                return;
            // Don't close if clicking inside the popup
            if (popupRef.current && popupRef.current.contains(target)) {
                return;
            }
            // If clicking inside ANY filter anchor button, let its own onClick handle switching directly!
            for (const key of Object.keys(anchorRefs.current)) {
                const anchorNode = anchorRefs.current[key];
                if (anchorNode && anchorNode.contains(target)) {
                    return;
                }
            }
            setActiveFilter(null);
        };
        const handleEscape = (event) => {
            if (event.key !== 'Escape')
                return;
            event.preventDefault();
            event.stopImmediatePropagation();
            setActiveFilter(null);
            anchorRefs.current[activeFilter]?.querySelector('button')?.focus({ preventScroll: true });
        };
        document.addEventListener('pointerdown', handlePointerDownOutside, true);
        document.addEventListener('keydown', handleEscape, true);
        return () => {
            document.removeEventListener('pointerdown', handlePointerDownOutside, true);
            document.removeEventListener('keydown', handleEscape, true);
        };
    }, [activeFilter]);
    const setAnchorRef = (filter) => (node) => {
        anchorRefs.current[filter] = node;
    };
    const toggleActiveFilter = (filter) => {
        if (activeFilter === filter) {
            setActiveFilter(null);
            return;
        }
        const anchor = anchorRefs.current[filter];
        if (anchor && typeof window !== 'undefined') {
            const anchorRect = anchor.getBoundingClientRect();
            const scrollLeft = window.scrollX || window.pageXOffset || 0;
            const scrollTop = window.scrollY || window.pageYOffset || 0;
            setPopupPosition({
                left: Math.round(scrollLeft + anchorRect.left),
                top: Math.round(scrollTop + anchorRect.bottom + 4)
            });
        }
        setActiveFilter(filter);
    };
    const popupClassName = 'filter-popup';
    const getPopupStyle = (style = {}) => ({
        ...style,
        left: `${popupPosition.left}px`,
        top: `${popupPosition.top}px`,
        ...(popupRoot ? { maxWidth: popupRoot.clientWidth - 16, maxHeight: popupRoot.clientHeight - 16 } : {})
    });
    const renderPopup = (filter, style, children) => {
        if (activeFilter !== filter || typeof document === 'undefined')
            return null;
        const isUnitFilter = filter === 'unit';
        return createPortal(<div ref={popupRef} className={popupClassName} style={getPopupStyle(style)} onClick={(e) => e.stopPropagation()}
            id={isUnitFilter ? unitPopupId : undefined} role={isUnitFilter ? 'group' : undefined} aria-label={isUnitFilter ? tr('유닛') : undefined}>
                {children}
            </div>, popupRoot || document.body);
    };
    // Date Slider Constants
    const dateSliderMin = useMemo(() => dateRange?.[0] ?? new Date('2020-09-30').getTime(), [dateRange]);
    const dateSliderMax = useMemo(() => dateRange?.[1] ?? new Date().getTime() + 86400000 * 30, [dateRange]); // Fallback only before data is available
    const dateSliderValue = useMemo(() => [
        startDate ? new Date(startDate).getTime() : dateSliderMin,
        endDate ? new Date(endDate).getTime() : dateSliderMax
    ], [startDate, endDate, dateSliderMin, dateSliderMax]);
    const handleDateSliderChange = (newVal) => {
        // Formats timestamp back to YYYY-MM-DD string
        const formatYMD = (ts) => {
            const d = new Date(ts);
            return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        };
        setStartDate(formatYMD(newVal[0]));
        setEndDate(formatYMD(newVal[1]));
    };
    // Toggle Helper
    const toggleFilter = (list, setList, value) => {
        if (list.includes(value)) {
            setList(list.filter(item => item !== value));
        }
        else {
            setList([...list, value]);
        }
    };
    // Character Groups for Layout
    const charGroups = [
        { name: 'VS', color: '#888888', chars: ['미쿠', '린', '렌', '루카', 'MEIKO', 'KAITO'] },
        { name: 'LN', color: '#4455DD', chars: ['이치카', '사키', '호나미', '시호'] },
        { name: 'MMJ', color: '#6FBA2C', chars: ['미노리', '하루카', '아이리', '시즈쿠'] },
        { name: 'VBS', color: '#EE1166', chars: ['코하네', '안', '아키토', '토우야'] },
        { name: 'WxS', color: '#FF9900', chars: ['츠카사', '에무', '네네', '루이'] },
        { name: '25', color: '#884499', chars: ['카나데', '마후유', '에나', '미즈키'] },
    ];
    // Helper to get stamp path
    const getStampPath = (charName) => {
        const id = characterMapping[charName]?.id || '01';
        return `${process.env.PUBLIC_URL || ''}/assets/characters/${id}.webp`;
    };
    return (<>
            <style>{`
                .filter-popup {
                    position: absolute;
                    background: var(--theme-surface, #ffffff);
                    border: 1px solid var(--liquid-glass-border, rgba(0, 0, 0, 0.12));
                    border-radius: 16px;
                    box-shadow: var(--liquid-glass-shadow-md);
                    z-index: 10000;
                    padding: 12px;
                    box-sizing: border-box;
                    width: max-content;
                    max-width: calc(100vw - 40px);
                    max-height: calc(100dvh - 16px);
                    overflow: auto;
                    animation: filter-popup-in 0.18s cubic-bezier(0.16, 1, 0.3, 1);
                }
                @keyframes filter-popup-in {
                    from {
                        opacity: 0;
                        transform: translateY(-6px) scale(0.97);
                    }
                    to {
                        opacity: 1;
                        transform: translateY(0) scale(1);
                    }
                }
                .card-filter-bar {
                    -ms-overflow-style: none;
                    scrollbar-width: none;
                }
                .card-filter-bar::-webkit-scrollbar {
                    display: none;
                }
                .filter-anchor,
                .filter-reset-btn {
                    flex: 0 0 auto;
                }
                @media (max-width: 768px) {
                    .filter-popup {
                        width: max-content;
                        max-width: calc(100vw - 16px);
                    }
                    .filter-option-grid.mobile-two-row {
                        display: grid !important;
                        grid-template-columns: repeat(3, minmax(0, 1fr));
                        gap: 6px;
                    }
                    .filter-option-grid.mobile-two-row .filter-option-btn {
                        min-width: 0;
                        width: 100%;
                        padding: 6px 4px;
                        text-align: center;
                        white-space: nowrap;
                    }
                    .filter-option-grid.mobile-two-row.attribute-grid {
                        justify-items: center;
                    }
                }
                .filter-btn {
                    padding: 7px 14px;
                    border-radius: 10px;
                    border: 1px solid transparent;
                    background: transparent;
                    color: var(--theme-text-muted);
                    font-size: 13px;
                    cursor: pointer;
                    font-weight: 700;
                    display: flex;
                    align-items: center;
                    gap: 5px;
                    white-space: nowrap;
                    transition: all 0.2s cubic-bezier(0.2, 0.8, 0.2, 1);
                }
                .filter-btn:hover {
                    background: var(--theme-hover, rgba(0, 0, 0, 0.05));
                    color: var(--theme-text);
                    transform: translateY(-1px);
                }
                .filter-btn.active {
                    background: var(--theme-accent, #ff6fa8) !important;
                    color: #fff !important;
                    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.15) !important;
                    border-color: transparent !important;
                }
                .card-filter-bar--unit-only .filter-btn {
                    border-color: var(--theme-border-strong, #c8ced7);
                    background: var(--theme-surface, #ffffff);
                    color: var(--theme-text);
                }
                .card-filter-bar--unit-only .filter-btn:hover {
                    background: var(--theme-surface-soft, #f3f4f6);
                    transform: none;
                }
                .filter-option-btn {
                    padding: 6px 12px;
                    font-size: 12px;
                    border-radius: 999px;
                    border: 1px solid var(--theme-border, #dfe3e8);
                    background: var(--theme-surface, #ffffff);
                    color: var(--theme-text-muted);
                    cursor: pointer;
                    box-shadow: var(--liquid-glass-shadow-sm);
                    transition: all 0.18s cubic-bezier(0.2, 0.8, 0.2, 1);
                }
                .filter-option-btn:hover {
                    background: var(--theme-hover, rgba(0, 0, 0, 0.05));
                    color: var(--theme-text);
                    transform: translateY(-1px);
                    border-color: var(--theme-border-strong, #c8ced7);
                }
                .filter-option-btn.selected {
                    border-color: transparent !important;
                    background: var(--theme-accent, #ff6fa8) !important;
                    color: #fff !important;
                    font-weight: bold;
                    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.15) !important;
                }
            `}</style>

            <div className={`card-filter-bar${unitOnly ? ' card-filter-bar--unit-only' : ''}`} onScroll={() => {
            if (activeFilter)
                setActiveFilter(null);
        }} style={{
            background: 'var(--liquid-glass-bg-subtle, #f8f9fa)',
            border: '1px solid var(--liquid-glass-border, rgba(0, 0, 0, 0.08))',
            borderRadius: 'var(--radius-lg)',
            boxShadow: 'var(--liquid-glass-shadow-sm)',
            backdropFilter: 'var(--liquid-glass-blur)',
            WebkitBackdropFilter: 'var(--liquid-glass-blur)',
            padding: '5px',
            display: 'flex',
            flexWrap: 'nowrap',
            gap: '5px',
            marginBottom: '15px',
            maxWidth: '100%',
            overflowX: 'auto',
            overflowY: 'hidden',
            position: 'relative',
            WebkitOverflowScrolling: 'touch',
            touchAction: 'pan-x',
            ...(characterOnly || characterAttributeOnly || unitOnly ? { padding: 0, marginBottom: 0, border: 0, borderRadius: 0, background: 'transparent',
                boxShadow: 'none', backdropFilter: 'none', WebkitBackdropFilter: 'none', overflow: 'visible' } : {})
        }}>

                {/* 1. Character Filter */}
                {!unitOnly && <div ref={setAnchorRef('character')} className="filter-anchor" style={{ position: 'relative' }}>
                    <button type="button" aria-label={tr('{name} 선택', { name: characterLabel })} aria-expanded={activeFilter === 'character'} onClick={() => toggleActiveFilter('character')} className={`filter-btn ${activeFilter === 'character' || selectedChars.length > 0 ? 'active' : ''}`}>
                        {characterLabel}
                        {selectedChars.length > 0 && (<div style={{ display: 'flex', alignItems: 'center', gap: '2px', marginLeft: '4px' }}>
                                <img src={getStampPath(selectedChars[0])} alt="" style={{ width: '16px', height: '16px', borderRadius: '50%' }}/>
                                {selectedChars.length > 1 && <span style={{ fontSize: '11px', background: 'rgba(0,0,0,0.2)', padding: '0 4px', borderRadius: 'var(--radius-xs)' }}>+{selectedChars.length - 1}</span>}
                            </div>)}
                    </button>
                    {renderPopup('character', {}, (<>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                                <div style={{ fontSize: '11px', color: 'var(--theme-text-muted, #888)' }}>{singleCharacter ? tr('{name} 선택', { name: characterLabel }) : tr('캐릭터 선택 (다중선택)')}</div>
                                {(singleCharacter || selectedChars.length > 0) && (<button type="button" onClick={() => { setSelectedChars([]); if (singleCharacter) {
                setActiveFilter(null);
                anchorRefs.current.character?.querySelector('button')?.focus({ preventScroll: true });
            } }} style={{
                    padding: '3px 8px',
                    fontSize: '11px',
                    border: '1px solid var(--liquid-glass-border, rgba(0,0,0,0.1))',
                    borderRadius: 'var(--radius-xs)',
                    background: 'var(--theme-surface-soft, #f3f4f6)',
                    color: 'var(--theme-text-muted, #666)',
                    cursor: 'pointer',
                    fontWeight: 600,
                    transition: 'all 0.15s ease'
                }}>
                                        {tr(singleCharacter ? '자동 선택' : '해제')}
                                    </button>)}
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                {charGroups.map(group => (<div key={group.name} style={{ display: 'flex', gap: '3px', padding: '3px 6px', background: `${group.color}15`, borderRadius: 'var(--radius-sm)', border: `1px solid ${group.color}40` }}>
                                        {group.chars.map(charName => {
                    const isSelected = selectedChars.includes(charName);
                    const disabled = disabledCharacters.includes(charName);
                    return (<button type="button" key={charName} disabled={disabled} aria-label={displayName(charName)} aria-pressed={isSelected} onClick={() => {
                            if (singleCharacter) {
                                setSelectedChars([charName]);
                                setActiveFilter(null);
                                anchorRefs.current.character?.querySelector('button')?.focus({ preventScroll: true });
                            }
                            else
                                toggleFilter(selectedChars, setSelectedChars, charName);
                        }} style={{
                            width: '32px', height: '32px',
                            padding: 0, background: 'transparent', boxSizing: 'content-box',
                            borderRadius: '50%', cursor: disabled ? 'default' : 'pointer',
                            opacity: disabled ? 0.25 : isSelected ? 1 : 0.6,
                            border: isSelected ? '2px solid var(--theme-accent, #ff6fa8)' : '2px solid transparent',
                            transform: isSelected ? 'scale(1.1)' : 'scale(1)',
                            overflow: 'hidden',
                            transition: 'all 0.2s',
                            boxShadow: isSelected ? '0 2px 8px var(--theme-accent-soft, rgba(255, 111, 168, 0.4))' : 'none'
                        }} title={displayName(charName)}>
                                                    <SmartImage src={getStampPath(charName)} alt={displayName(charName)} style={{ width: '100%', height: '100%', objectFit: 'cover' }}/>
                                                </button>);
                })}
                                    </div>))}
                            </div>
                        </>))}
                </div>}

                {!characterOnly && <>
                {setSelectedUnits && UNITS && (<div ref={setAnchorRef('unit')} className="filter-anchor" style={{ position: 'relative' }}>
                        <button type="button" aria-expanded={activeFilter === 'unit'} aria-controls={activeFilter === 'unit' ? unitPopupId : undefined}
                            onClick={() => toggleActiveFilter('unit')} className={`filter-btn ${activeFilter === 'unit' || selectedUnits.length > 0 ? 'active' : ''}`}>
                            {tr('유닛')} {selectedUnits.length > 0 && `(${selectedUnits.length})`}
                        </button>
                        {renderPopup('unit', { width: '294px' }, (<>
                                <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '6px' }}>
                                    <button type="button" className="filter-option-btn" aria-label={tr('유닛 전체 선택 해제')} title={tr('전체 보기')} onClick={() => { setSelectedUnits([]); setShowVSOptions(false); }}>
                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                            <path d="M3 10a9 9 0 1 1 2 8M3 4v6h6"/>
                                        </svg>
                                    </button>
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '6px' }}>
                                    {UNITS.filter(unit => unit.value !== 'original_vs').map(unit => {
                        const isVS = unit.value === vsUnit;
                        const isSelected = isVS ? hasVSSelection : selectedUnits.includes(unit.value);
                        const logo = unit.logo || unitLogos[unit.value];
                        const label = tr(unit.label);
                        return (<button key={unit.value} type="button" aria-label={label} title={label} aria-pressed={isSelected} aria-expanded={isVS ? showVSOptions : undefined} className={`filter-option-btn ${isSelected ? 'selected' : ''}`} style={{ minWidth: 0, height: logo ? '64px' : '32px', padding: '5px', display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={() => {
                                if (!isVS) {
                                    toggleFilter(selectedUnits, setSelectedUnits, unit.value);
                                }
                                else if (hasVSSelection) {
                                    setSelectedUnits(selectedUnits.filter(value => value !== vsUnit && value !== 'original_vs'));
                                    setShowVSOptions(false);
                                }
                                else {
                                    setShowVSOptions(!showVSOptions);
                                }
                            }}>
                                                {logo ? <img src={logo} alt="" style={{ width: '100%', height: '35px', objectFit: 'contain' }}/> : label}
                                            </button>);
                    })}
                                </div>
                                {showVSOptions && (<div role="group" aria-label={tr('버싱 범위')} style={{ display: 'flex', gap: '6px', marginTop: '8px', paddingTop: '8px', borderTop: '1px solid var(--theme-border, #ddd)' }}>
                                        {UNITS.filter(unit => unit.value === vsUnit || unit.value === 'original_vs').map(unit => (<button key={unit.value} aria-label={unit.label} title={unit.label} aria-pressed={selectedUnits.includes(unit.value)} className={`filter-option-btn ${selectedUnits.includes(unit.value) ? 'selected' : ''}`} style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }} onClick={() => selectVSOption(unit.value)}>
                                                <img src={unitLogos[unit.value]} alt="" style={{ width: '64px', height: '32px', objectFit: 'contain' }}/>
                                                {unit.value === 'original_vs' && <span style={{ fontSize: '11px' }}>{tr('(원시)')}</span>}
                                            </button>))}
                                    </div>)}
                            </>))}
                    </div>)}

                {!unitOnly && <>
                {/* 2. Rarity Filter */}
                {!hideRarity && (<div ref={setAnchorRef('rarity')} className="filter-anchor" style={{ position: 'relative' }}>
                        <button onClick={() => toggleActiveFilter('rarity')} className={`filter-btn ${activeFilter === 'rarity' || selectedRarities.length > 0 ? 'active' : ''}`}>
                            {tr('레어리티')} {selectedRarities.length > 0 && '●'}
                        </button>
                        {renderPopup('rarity', { minWidth: '150px' }, (<>
                                <div style={{ fontSize: '11px', color: 'var(--theme-text-subtle)', marginBottom: '8px' }}>{tr('레어리티')}</div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                                    {RARITIES.map(rarity => (<button key={rarity} onClick={() => toggleFilter(selectedRarities, setSelectedRarities, rarity)} className={`filter-option-btn ${selectedRarities.includes(rarity) ? 'selected' : ''}`}>
                                            {rarity === 'BD' ? (<span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                                    <span style={{
                                width: '9px',
                                height: '9px',
                                backgroundColor: 'currentColor',
                                WebkitMaskImage: 'url(/assets/card_style/rairity_birth.webp)',
                                maskImage: 'url(/assets/card_style/rairity_birth.webp)',
                                WebkitMaskSize: 'contain',
                                maskSize: 'contain',
                                WebkitMaskRepeat: 'no-repeat',
                                maskRepeat: 'no-repeat',
                                display: 'inline-block'
                            }}/>
                                                    BD
                                                </span>) : `${rarity}★`}
                                        </button>))}
                                </div>
                            </>))}
                    </div>)}

                {/* 3. Attribute Filter */}
                {ATTRIBUTES && (<div ref={setAnchorRef('attribute')} className="filter-anchor" style={{ position: 'relative' }}>
                        <button onClick={() => toggleActiveFilter('attribute')} className={`filter-btn ${activeFilter === 'attribute' || (selectedAttributes && selectedAttributes.length > 0) ? 'active' : ''}`}>
                            {tr('속성')} {selectedAttributes && selectedAttributes.length > 0 && (<div style={{ display: 'flex', alignItems: 'center', gap: '2px', marginLeft: '4px' }}>
                                    <img src={`/assets/card_style/${selectedAttributes[0]}.webp`} alt="" style={{ width: '16px', height: '16px' }}/>
                                    {selectedAttributes.length > 1 && <span style={{ fontSize: '11px', background: 'rgba(0,0,0,0.2)', padding: '0 4px', borderRadius: 'var(--radius-xs)' }}>+{selectedAttributes.length - 1}</span>}
                                </div>)}
                        </button>
                        {renderPopup('attribute', { minWidth: '180px' }, (<>
                                <div style={{ fontSize: '11px', color: 'var(--theme-text-subtle)', marginBottom: '8px' }}>{tr('속성')}</div>
                                <div className="filter-option-grid mobile-two-row attribute-grid" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'center' }}>
                                    {ATTRIBUTES.map(attr => {
                        const isSelected = selectedAttributes && selectedAttributes.includes(attr.value);
                        return (<div key={attr.value} onClick={() => toggleFilter(selectedAttributes || [], setSelectedAttributes, attr.value)} style={{
                                width: '36px',
                                height: '36px',
                                borderRadius: '50%',
                                cursor: 'pointer',
                                opacity: isSelected ? 1 : 0.4,
                                transform: isSelected ? 'scale(1.15)' : 'scale(1)',
                                transition: 'all 0.2s',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center'
                            }} title={tr(attr.label)}>
                                                <img src={`/assets/card_style/${attr.value}.webp`} alt={tr(attr.label)} style={{ width: '30px', height: '30px' }}/>
                                            </div>);
                    })}
                                </div>
                            </>))}
                    </div>)}

                {/* 4. Type Filter */}
                {!characterAttributeOnly && <>
                <div ref={setAnchorRef('type')} className="filter-anchor" style={{ position: 'relative' }}>
                    <button onClick={() => toggleActiveFilter('type')} className={`filter-btn ${activeFilter === 'type' || selectedTypes.length > 0 ? 'active' : ''}`}>
                        {tr('종류')} {selectedTypes.length > 0 && '●'}
                    </button>
                    {renderPopup('type', { minWidth: '150px' }, (<>
                            <div style={{ fontSize: '11px', color: 'var(--theme-text-subtle)', marginBottom: '8px' }}>{tr('카드 종류')}</div>
                            <div className="filter-option-grid mobile-two-row" style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                                {TYPES.map(type => (<button key={type.value} onClick={() => toggleFilter(selectedTypes, setSelectedTypes, type.value)} className={`filter-option-btn ${selectedTypes.includes(type.value) ? 'selected' : ''}`}>
                                        {type.label}
                                    </button>))}
                            </div>
                        </>))}
                </div>

                {/* 5. Skill Filter */}
                <div ref={setAnchorRef('skill')} className="filter-anchor" style={{ position: 'relative' }}>
                    <button onClick={() => toggleActiveFilter('skill')} className={`filter-btn ${activeFilter === 'skill' || selectedSkills.length > 0 ? 'active' : ''}`}>
                        {tr('스킬')} {selectedSkills.length > 0 && '●'}
                    </button>
                    {renderPopup('skill', { minWidth: '200px' }, (<>
                            <div style={{ fontSize: '11px', color: 'var(--theme-text-subtle)', marginBottom: '8px' }}>{tr('스킬')}</div>
                            <div className="filter-option-grid mobile-two-row" style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                                {SKILLS.map(skill => (<button key={skill.value} onClick={() => toggleFilter(selectedSkills, setSelectedSkills, skill.value)} className={`filter-option-btn ${selectedSkills.includes(skill.value) ? 'selected' : ''}`}>
                                        {skill.label}
                                    </button>))}
                            </div>
                        </>))}
                </div>

                {/* 6. Date Filter */}
                </>}
                {showDateFilter && (<div ref={setAnchorRef('date')} className="filter-anchor" style={{ position: 'relative' }}>
                        <button onClick={() => toggleActiveFilter('date')} className={`filter-btn ${activeFilter === 'date' || startDate || endDate ? 'active' : ''}`}>
                            {tr('날짜')} {(startDate || endDate) && '●'}
                        </button>
                        {renderPopup('date', { minWidth: '220px' }, (<>
                                <div style={{ fontSize: '11px', color: 'var(--theme-text-subtle)', marginBottom: '8px' }}>{tr('날짜 범위 (출시일 기준)')}</div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <label style={{ fontSize: '12px', width: '40px' }}>{tr('시작일')}</label>
                                        <input type="date" value={startDate || ''} onChange={(e) => setStartDate(e.target.value)} style={{ padding: '4px', borderRadius: 'var(--radius-xs)', border: '1px solid var(--theme-border)', flex: 1, fontFamily: 'inherit' }}/>
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <label style={{ fontSize: '12px', width: '40px' }}>{tr('종료일')}</label>
                                        <input type="date" value={endDate || ''} onChange={(e) => setEndDate(e.target.value)} style={{ padding: '4px', borderRadius: 'var(--radius-xs)', border: '1px solid var(--theme-border)', flex: 1, fontFamily: 'inherit' }}/>
                                    </div>
                                    <div style={{ marginTop: '10px', padding: '0 10px' }}>
                                        <SongDualRangeSlider min={dateSliderMin} max={dateSliderMax} value={dateSliderValue} onChange={handleDateSliderChange} formatLabel={(val) => {
                        const d = new Date(val);
                        return `${d.getFullYear()}.${d.getMonth() + 1}`;
                    }} step={86400000} // 1 day
                />
                                    </div>
                                    {(startDate || endDate) && (<button onClick={() => { setStartDate(''); setEndDate(''); }} style={{ padding: '4px', background: 'var(--theme-surface-soft)', border: '1px solid var(--theme-border)', borderRadius: 'var(--radius-xs)', cursor: 'pointer', fontSize: '12px', marginTop: '4px' }}>
                                            {tr('날짜 초기화')}
                                        </button>)}
                                </div>
                            </>))}
                    </div>)}

                {/* Reset Button */}
                {onReset && (selectedUnits.length > 0 || selectedChars.length > 0 || selectedTypes.length > 0 || selectedRarities.length > 0 || selectedSkills.length > 0 || (selectedAttributes && selectedAttributes.length > 0) || startDate || endDate) && (<button onClick={onReset} style={{
                    padding: '6px 14px',
                    fontSize: '12px',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--theme-danger-border, rgba(239, 68, 68, 0.35))',
                    background: 'var(--theme-red-soft, rgba(239, 68, 68, 0.1))',
                    color: 'var(--theme-danger-text, #ef4444)',
                    cursor: 'pointer',
                    fontWeight: 'bold',
                    transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
                    height: '32px',
                    display: 'flex',
                    alignItems: 'center',
                    boxShadow: 'var(--liquid-glass-shadow-sm)'
                }} className="filter-reset-btn">
                        {tr('초기화')}
                    </button>)}
                </>}
                </>}
            </div>
        </>);
};
export default React.memo(CardFilterBar);
