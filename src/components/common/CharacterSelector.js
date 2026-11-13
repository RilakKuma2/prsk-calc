import React, { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { characterBirthdays } from '../../data/characterBirthdays';

const UNITS = [
    { name: 'Leo/need', ids: ['01', '02', '03', '04'], bg: 'bg-indigo-50' },
    { name: 'MORE MORE JUMP!', ids: ['05', '06', '07', '08'], bg: 'bg-green-50' },
    { name: 'Vivid BAD SQUAD', ids: ['09', '10', '11', '12'], bg: 'bg-red-50' },
    { name: 'Wonderlands×Showtime', ids: ['13', '14', '15', '16'], bg: 'bg-orange-50' },
    { name: '25-ji, Nightcord de.', ids: ['17', '18', '19', '20'], bg: 'bg-purple-50' },
    { name: 'VIRTUAL SINGER', ids: ['21', '22', '23', '24', '25', '26'], bg: 'bg-gray-50' }
];

const CharacterSelector = ({ selectedId, onSelect, language, iconOnly = false, ariaLabel, emptyLabel = '', disabledIds = [] }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [menuStyle, setMenuStyle] = useState({});
    const containerRef = useRef(null);
    const menuRef = useRef(null);
    const disabled = new Set(disabledIds.map(Number));


    // Close on click outside & scroll & resize
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (containerRef.current && !containerRef.current.contains(event.target)) {
                setIsOpen(false);
            }
        };

        const handleScroll = event => { if (!menuRef.current?.contains(event.target)) setIsOpen(false); };
        const handleResize = () => setIsOpen(false);

        if (isOpen) {
            document.addEventListener('mousedown', handleClickOutside);
            // Use capture for scrolling to detect scrolling in any parent
            window.addEventListener('scroll', handleScroll, { capture: true });
            window.addEventListener('resize', handleResize);
        }
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            window.removeEventListener('scroll', handleScroll, { capture: true });
            window.removeEventListener('resize', handleResize);
        };
    }, [isOpen]);

    useLayoutEffect(() => {
        if (!isOpen || !containerRef.current) return;
        const positionMenu = () => {
            const rect = containerRef.current.getBoundingClientRect();
            const width = Math.min(330, window.innerWidth - 32);
            const below = window.innerHeight - rect.bottom - 16, above = rect.top - 16;
            const upward = below < 280 && above > below;
            const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)) - rect.left;
            const next = { width, left, maxHeight: Math.max(80, upward ? above : below),
                top: upward ? 'auto' : 'calc(100% + 8px)', bottom: upward ? 'calc(100% + 8px)' : 'auto' };
            setMenuStyle(old => Object.keys(next).every(key => old[key] === next[key]) ? old : next);
        };
        positionMenu();
        const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(positionMenu) : null;
        observer?.observe(containerRef.current.closest('[role="dialog"]') || containerRef.current);
        return () => observer?.disconnect();
    }, [isOpen]);

    const getCharData = (id) => {
        const idStr = String(id).padStart(2, '0');
        return characterBirthdays.find(c => c.image === idStr);
    };

    const getCharName = (charData) => {
        if (!charData) return '';
        if (language === 'ja') return charData.nameJa;
        if (language === 'en') return charData.nameEn;
        return charData.nameKo;
    };

    const selectedChar = getCharData(selectedId);

    return (
        <div className="inline-block text-left" ref={containerRef} style={{ position: 'relative' }} onKeyDown={event => {
            if (isOpen && event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setIsOpen(false); }
        }}>
            {/* Trigger Button */}
            <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                className={iconOnly
                    ? 'flex h-11 w-11 items-center justify-center rounded-lg border border-gray-300 bg-white p-1 shadow-sm transition-all hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-indigo-500'
                    : 'flex items-center gap-2 pl-2 pr-3 py-1.5 bg-white border border-gray-300 rounded-lg shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all'
                }
                aria-label={ariaLabel || getCharName(selectedChar) || emptyLabel}
                aria-expanded={isOpen}
                aria-haspopup="true"
                title={getCharName(selectedChar) || emptyLabel}
            >
                {selectedChar && (
                    <div className={`${iconOnly ? 'w-9 h-9' : 'w-8 h-8'} rounded-full overflow-hidden border border-gray-200 flex-shrink-0`}>
                        <img
                            src={`${process.env.PUBLIC_URL}/assets/characters/${selectedChar.image}.webp`}
                            alt={getCharName(selectedChar)}
                            className="w-full h-full object-cover"
                            onError={(e) => { e.target.style.display = 'none' }}
                        />
                    </div>
                )}
                {!iconOnly && (
                    <>
                        <span className="font-bold text-gray-700 text-lg">
                            {getCharName(selectedChar) || emptyLabel}
                        </span>
                        <svg className={`w-4 h-4 text-gray-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                        </svg>
                    </>
                )}
            </button>

            {/* Dropdown Panel - Anchored to button */}
            {isOpen && (
                <div
                    ref={menuRef}
                    style={{
                        position: 'absolute',
                        top: 'calc(100% + 8px)',
                        left: 0,
                        zIndex: 500,
                        width: 'max-content',
                        maxWidth: '90vw',
                        maxHeight: 'calc(100vh - 200px)',
                        overflowY: 'auto',
                        ...menuStyle,
                    }}
                >
                    <div
                        className="bg-white rounded-xl shadow-2xl ring-1 ring-black ring-opacity-5 overflow-hidden animate-fade-in origin-top"
                    >
                        <div className="p-3 space-y-2">
                            {emptyLabel && <button type="button" className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-bold text-gray-600" onClick={() => { onSelect(null); setIsOpen(false); }}>{emptyLabel}</button>}
                            {UNITS.map((unit, idx) => (
                                <div key={idx} className={`p-2 rounded-lg ${unit.bg}`}>
                                    <div role="group" aria-label={unit.name} className="gap-2" style={{ display: 'grid', gridTemplateColumns: `repeat(${unit.ids.length}, minmax(0, 1fr))` }}>
                                        {unit.ids.map(id => {
                                            const charData = characterBirthdays.find(c => c.image === id);
                                            const isSelected = String(selectedId) === String(Number(id));

                                            if (!charData) return null;

                                            return (
                                                <button
                                                    key={id}
                                                    type="button"
                                                    disabled={disabled.has(Number(id))}
                                                    onClick={() => {
                                                        onSelect(Number(id));
                                                        setIsOpen(false);
                                                    }}
                                                    className={`relative group w-full max-w-12 aspect-square justify-self-center rounded-full overflow-hidden transition-all duration-200 disabled:opacity-30 disabled:cursor-not-allowed ${isSelected ? 'ring-2 ring-indigo-500 ring-offset-2 scale-110' : 'enabled:hover:scale-110 enabled:hover:shadow-md border border-gray-200'}`}
                                                    title={getCharName(charData)}
                                                >
                                                    <img
                                                        src={`${process.env.PUBLIC_URL}/assets/characters/${id}.webp`}
                                                        alt={getCharName(charData)}
                                                        className="w-full h-full object-cover"
                                                    />
                                                    {isSelected && (
                                                        <div className="absolute inset-0 bg-indigo-500/20 flex items-center justify-center">
                                                        </div>
                                                    )}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default CharacterSelector;
