import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from '../../contexts/LanguageContext';
import useModalAccessibility from '../../hooks/useModalAccessibility';
import './SkillPushControl.css';

export function SkillPushHelp({ label, description }) {
    const [open, setOpen] = useState(false);
    const [position, setPosition] = useState(null);
    const buttonRef = useRef(null);
    const tooltipRef = useRef(null);
    const tooltipId = useId();
    useLayoutEffect(() => {
        if (!open) return undefined;
        const update = () => {
            const anchor = buttonRef.current?.getBoundingClientRect();
            if (!anchor) return;
            const viewport = window.visualViewport;
            const leftEdge = (viewport?.offsetLeft ?? 0) + 12;
            const topEdge = (viewport?.offsetTop ?? 0) + 12;
            const width = Math.min(288, (viewport?.width ?? window.innerWidth) - 24);
            const bottomEdge = (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight) - 12;
            const height = Math.min(tooltipRef.current?.scrollHeight ?? 100, bottomEdge - topEdge);
            const left = Math.max(leftEdge, Math.min(anchor.left + anchor.width / 2 - width / 2,
                leftEdge + (viewport?.width ?? window.innerWidth) - 24 - width));
            const top = anchor.bottom + 8 + height <= bottomEdge ? anchor.bottom + 8
                : Math.max(topEdge, anchor.top - height - 8);
            setPosition({ left, top, width, maxHeight: Math.max(40, bottomEdge - top) });
        };
        update();
        window.addEventListener('resize', update);
        window.addEventListener('scroll', update, true);
        window.visualViewport?.addEventListener('resize', update);
        window.visualViewport?.addEventListener('scroll', update);
        return () => {
            window.removeEventListener('resize', update);
            window.removeEventListener('scroll', update, true);
            window.visualViewport?.removeEventListener('resize', update);
            window.visualViewport?.removeEventListener('scroll', update);
        };
    }, [open, description]);
    useEffect(() => {
        if (!open) return undefined;
        const outside = event => {
            if (!buttonRef.current?.contains(event.target) && !tooltipRef.current?.contains(event.target)) setOpen(false);
        };
        const escape = event => { if (event.key === 'Escape') setOpen(false); };
        document.addEventListener('pointerdown', outside);
        document.addEventListener('keydown', escape);
        return () => {
            document.removeEventListener('pointerdown', outside);
            document.removeEventListener('keydown', escape);
        };
    }, [open]);
    return <span className="skill-push-help-container">
        <button ref={buttonRef} type="button" className="skill-push-help" aria-label={label}
            aria-expanded={open} aria-controls={tooltipId} aria-describedby={open ? tooltipId : undefined}
            onClick={() => setOpen(value => !value)}>?</button>
        {open && createPortal(<div ref={tooltipRef} id={tooltipId} role="tooltip" className="skill-push-tooltip"
            style={{ ...position, visibility: position ? 'visible' : 'hidden' }}>{description}</div>, document.body)}
    </span>;
}

const ICON_PATHS = {
    clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
    target: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="0.8" /></>,
    multi: <><circle cx="9" cy="8.5" r="3" /><path d="M3.5 18.5a5.5 5.5 0 0 1 11 0" />
        <circle cx="16.5" cy="9.5" r="2.5" /><path d="M15.8 14.1a4.6 4.6 0 0 1 4.7 4.4" /></>,
};

function GuideIcon({ name }) {
    return <span className={`spg-icon spg-icon-${name}`} aria-hidden="true">
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2"
            strokeLinecap="round" strokeLinejoin="round">{ICON_PATHS[name]}</svg>
    </span>;
}

// One grouped-list row. Its ? opens a small detail bubble on hover, focus or tap.
function GuideRow({ id, icon, title, text, note, noteLabel, activeNote, onNote }) {
    const noteId = useId();
    const open = activeNote?.id === id;
    return <li className={`spg-row${icon ? ' has-icon' : ''}`}>
        {icon && <GuideIcon name={icon} />}
        <div className="spg-row-body">
            <p className="spg-row-title">{title}</p>
            {text && <p className="spg-row-text">{text}</p>}
        </div>
        {note && <button type="button" className="spg-note-button" aria-label={noteLabel}
            aria-expanded={open} aria-describedby={open ? noteId : undefined}
            onPointerEnter={event => { if (event.pointerType === 'mouse') onNote('show', id); }}
            onPointerLeave={event => { if (event.pointerType === 'mouse') onNote('hide', id); }}
            onFocus={() => onNote('show', id)} onBlur={() => onNote('hide', id)}
            onClick={() => onNote('toggle', id)}>?</button>}
        {note && open && <p id={noteId} role="tooltip" className="spg-note-popover">{note}</p>}
    </li>;
}

// Mode text marks {edge:...} skill edges and {late:...} / {early:...} timing (LATE / FAST colors).
function renderModeText(text) {
    return text.split(/(\{(?:edge|late|early):[^}]+\})/).filter(Boolean).map((part, index) => {
        const match = /^\{(edge|late|early):([^}]+)\}$/.exec(part);
        return match ? <b key={index} className={`spg-${match[1]}`}>{match[2]}</b> : part;
    });
}

// Vertical note lanes, later time higher. Two zoomed windows around the skill start and
// end share one tall skill box; its middle is compressed. PERFECT is the normal-note window.
const PERFECT_MS = 41.7;
const LANE = { left: 64, width: 256 / 3, header: 22, scale: 0.65, end: 80, start: 214, height: 258 };
// Example notes in ms from a skill edge, and each scenario's hit offset for those notes.
const LANE_NOTES = [{ edge: 'start', at: 0 }, { edge: 'end', at: -35 }, { edge: 'end', at: 35 }];
const ON_TIME_NOTES = [...LANE_NOTES, { edge: 'end', at: 0, boundaryExample: true }];
const LANE_HITS = { on: [0, 0, 0, 0], push: [24, 0, -41], drop: [-30, 40, 0] };

function noteStatus(note, hit) {
    const inside = time => note.edge === 'start' ? time >= 0 : time < 0;
    const before = inside(note.at), after = inside(note.at + hit);
    return after ? (before ? 'in' : 'gain') : (before ? 'lost' : 'out');
}

function TimingLanes({ timing }) {
    const y = (edge, ms) => (edge === 'start' ? LANE.start : LANE.end) - ms * LANE.scale;
    const half = 80 * LANE.scale;
    const gapTop = LANE.end + half, gapBottom = LANE.start - half;
    const right = LANE.left + LANE.width * 3;
    return <svg className="spg-lanes" viewBox={`0 0 ${right} ${LANE.height}`} role="img"
        aria-label={timing.rows.map(row => row.label).join(', ')}>
        {timing.rows.map((row, lane) => {
            const x = LANE.left + LANE.width * lane;
            return <g key={row.kind}>
                <text className={`spg-lane-title tone-${row.kind}`} x={x + LANE.width / 2} y="14" textAnchor="middle">{row.label}</text>
                <rect className="spg-lane" x={x + 3} y={LANE.header + 2} width={LANE.width - 6} height={LANE.height - LANE.header - 6} rx="10" />
            </g>;
        })}
        <rect className="spg-lane-skill" x={LANE.left + 3} y={LANE.end} width={right - LANE.left - 6} height={LANE.start - LANE.end} />
        {[gapTop, gapBottom].map(gap => <line key={gap} className="spg-lane-gap" x1={LANE.left + 3} x2={right - 3} y1={gap} y2={gap} />)}
        {[['end', LANE.end], ['start', LANE.start]].map(([edge, edgeY]) => <g key={edge}>
            <line className="spg-lane-edge" x1={LANE.left + 3} x2={right - 3} y1={edgeY} y2={edgeY} />
            <text className="spg-lane-axis" x={LANE.left - 6} y={edgeY + 3.5} textAnchor="end">{timing.edges[edge]}</text>
        </g>)}
        <text className="spg-lane-duration" x={LANE.left - 6} y={(gapTop + gapBottom) / 2 + 3.5} textAnchor="end">{timing.duration}</text>
        {timing.rows.map((row, lane) => {
            const x = LANE.left + LANE.width * lane + 11, width = LANE.width - 22;
            return <g key={row.kind}>{(row.kind === 'on' ? ON_TIME_NOTES : LANE_NOTES).map((note, index) => {
                const hit = LANE_HITS[row.kind][index];
                const noteY = y(note.edge, note.at), hitY = y(note.edge, note.at + hit);
                const way = Math.sign(hitY - noteY), center = x + width / 2, tip = hitY - way * 4.5;
                const status = noteStatus(note, hit);
                // Put the result tag on the side away from the arrow (unmoved: away from the other end note).
                const below = way > 0 || (way === 0 && note.edge === 'end' && note.at < 0);
                return <g key={index}>
                    {!note.boundaryExample && <rect className="spg-lane-perfect" x={x - 3} y={y(note.edge, note.at + PERFECT_MS)}
                        width={width + 6} height={PERFECT_MS * 2 * LANE.scale} rx="6" />}
                    {hit !== 0 && <rect className="spg-lane-note" x={x} y={noteY - 3.5} width={width} height="7" rx="3.5" />}
                    {Math.abs(hitY - noteY) > 14 && <g className="spg-lane-move">
                        <path d={`M${center} ${noteY + way * 4}V${tip - way * 3}`} />
                        <path className="spg-lane-arrow" d={`M${center - 3} ${tip - way * 4}L${center} ${tip}L${center + 3} ${tip - way * 4}Z`} />
                    </g>}
                    <rect className={`spg-lane-hit status-${status}`} x={x} y={hitY - 3.5} width={width} height="7" rx="3.5" />
                    <text className={`spg-lane-tag tag-${status}`} x={center} y={below ? hitY + 12 : hitY - 6.5} textAnchor="middle">
                        {status === 'in' || status === 'gain' ? timing.tags.applied : timing.tags.missed}
                    </text>
                </g>;
            })}</g>;
        })}
    </svg>;
}

// `multiFirst` (multi live context) leads with the multi section and moves the mode summary last.
function SkillPushGuideModal({ onClose, showDrop, multiFirst }) {
    const { t } = useTranslation();
    const guide = t('power.skill_push_guide');
    const closeRef = useRef(null);
    const titleId = useId();
    const dialogRef = useModalAccessibility({ isOpen: true, onClose, initialFocusRef: closeRef });
    const [activeNote, setActiveNote] = useState(null);
    useEffect(() => {
        if (!activeNote) return undefined;
        const outside = event => {
            if (!event.target.closest?.('.spg-note-button, .spg-note-popover')) setActiveNote(null);
        };
        document.addEventListener('pointerdown', outside);
        return () => document.removeEventListener('pointerdown', outside);
    }, [activeNote]);
    const onNote = (action, id) => setActiveNote(current => {
        if (action === 'show') return current?.pinned ? current : { id, pinned: false };
        if (action === 'hide') return current?.id === id && !current.pinned ? null : current;
        return current?.id === id && current.pinned ? null : { id, pinned: true };
    });
    if (!guide || typeof guide !== 'object') return null;
    const { timing } = guide;
    const modes = [{ key: 'push', label: t('power.skill_push') },
        ...(showDrop ? [{ key: 'drop', label: t('power.skill_drop') }] : [])];
    const modesList = <dl className="spg-modes">
        {modes.map(mode => <div key={mode.key} className={`spg-mode spg-mode-${mode.key}`}>
            <dt>{mode.label}</dt><dd><span>{renderModeText(guide.modes[mode.key])}</span></dd>
        </div>)}
    </dl>;
    const basicsSection = <section className="spg-section">
        <h3>{guide.basics.title}</h3>
        <ul className="spg-group">{guide.basics.rows.map((row, index) => <GuideRow key={index}
            id={`basics-${index}`} noteLabel={guide.note_label} activeNote={activeNote} onNote={onNote} {...row} />)}</ul>
    </section>;
    const timingSection = <section className="spg-section">
        <h3>{timing.title} <span>({timing.window})</span></h3>
        <div className="spg-group spg-scenes">
            <TimingLanes timing={timing} />
            <ul className="spg-legend">
                <li><i className="spg-key-skill" />{timing.legend.skill}</li>
                <li><i className="spg-key-perfect" />{timing.legend.perfect}</li>
                <li><i className="spg-key-note" />{timing.legend.note}</li>
            </ul>
        </div>
    </section>;
    const multiSection = <section className="spg-section">
        <h3>{guide.multi.title}</h3>
        <div className="spg-group spg-callout">
            <GuideIcon name="multi" />
            <dl>{guide.multi.lines.map(line => <div key={line.tag}><dt>{line.tag}</dt><dd>{line.text}{line.description && <span className="spg-callout-description">{line.description}</span>}</dd></div>)}</dl>
        </div>
    </section>;
    // Portal clicks still bubble through React parents; keep them inside the guide.
    return createPortal(<div className="spg-overlay" onClick={event => { event.stopPropagation(); onClose(); }}>
        <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}
            className="spg-dialog" onClick={event => event.stopPropagation()}>
            <header className="spg-header">
                <h2 id={titleId}>{guide.title}</h2>
                <button ref={closeRef} type="button" className="spg-close" aria-label={guide.close} onClick={onClose}>
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.6"
                        strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
                </button>
            </header>
            <div className="spg-body">{multiFirst
                ? <>{multiSection}{basicsSection}{timingSection}<section className="spg-section"><h3>{guide.modes_title}</h3>{modesList}</section></>
                : <>{modesList}{basicsSection}{timingSection}{multiSection}</>}</div>
        </div>
    </div>, document.body);
}

function SkillPushGuideButton({ label, showDrop, multiFirst }) {
    const [open, setOpen] = useState(false);
    return <span className="skill-push-help-container">
        <button type="button" className="skill-push-help" aria-label={label} aria-haspopup="dialog"
            onClick={() => setOpen(true)}>?</button>
        {open && <SkillPushGuideModal showDrop={showDrop} multiFirst={multiFirst} onClose={() => setOpen(false)} />}
    </span>;
}

// Without a custom description, ? opens the skill timing guide. `showDropGuide` adds the
// drop mode summary, `guideMultiFirst` leads with multi live; `help={false}` hides the ?.
export default function SkillPushControl({ checked, onChange, label, helpLabel, description, help = true,
    showDropGuide = false, guideMultiFirst = false }) {
    const { t } = useTranslation();
    const resolvedHelpLabel = helpLabel ?? t('power.skill_timing_help_label');
    return <div className="skill-push-control">
        <label>
            <input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} />
            <span>{label ?? t('power.skill_push')}</span>
        </label>
        {help && (description === undefined
            ? <SkillPushGuideButton label={resolvedHelpLabel} showDrop={showDropGuide} multiFirst={guideMultiFirst} />
            : <SkillPushHelp label={resolvedHelpLabel} description={description} />)}
    </div>;
}
