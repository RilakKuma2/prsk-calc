// Adapted from sekai-statics/src/components/common/CustomDropdown.tsx for the calculator.
import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { createFrameScheduler, hasSameStyle } from './frameScheduler.js';
import './CustomDropdown.css';
import { useEventDeckText } from '../i18n';
// Accept existing option markup so conditional and translated labels stay at the call site.
function readOptions(children) {
    return React.Children.toArray(children).flatMap(child => {
        if (!React.isValidElement(child))
            return [];
        if (child.type === 'option')
            return [{ value: child.props.value, label: child.props.children, disabled: child.props.disabled }];
        return readOptions(child.props.children);
    });
}
export default function CustomDropdown({ value, options, children, onChange, ariaLabel, className = '', style, disabled, id, title, name, open: controlledOpen, onOpenChange, placeholder: suppliedPlaceholder, ...aria }) {
    const { tr } = useEventDeckText();
    const placeholder = suppliedPlaceholder || tr('선택');
    const items = useMemo(() => options || readOptions(children), [options, children]);
    const [localOpen, setLocalOpen] = useState(false);
    const open = controlledOpen ?? localOpen;
    const setOpen = (next) => {
        const value = typeof next === 'function' ? next(open) : next;
        setLocalOpen(value);
        onOpenChange?.(value);
    };
    const [position, setPosition] = useState({ position: 'fixed', visibility: 'hidden' });
    const rootRef = useRef(null);
    const triggerRef = useRef(null);
    const menuRef = useRef(null);
    const menuId = useId();
    const searchRef = useRef({ text: '', time: 0 });
    const selected = items.find(option => String(option.value) === String(value));
    const label = ariaLabel || aria['aria-label'] || title || tr('선택');
    const close = (restoreFocus = false) => {
        setOpen(false);
        if (restoreFocus)
            triggerRef.current?.focus({ preventScroll: true });
    };
    const closeCurrent = useRef(close);
    closeCurrent.current = close;
    const focusOption = (index) => {
        const buttons = menuRef.current?.querySelectorAll('button:not(:disabled)');
        if (!buttons?.length)
            return;
        const button = buttons[(index + buttons.length) % buttons.length];
        button?.focus({ preventScroll: true });
        if (button && menuRef.current) {
            const menu = menuRef.current;
            if (button.offsetTop < menu.scrollTop)
                menu.scrollTop = button.offsetTop;
            else if (button.offsetTop + button.offsetHeight > menu.scrollTop + menu.clientHeight)
                menu.scrollTop = button.offsetTop + button.offsetHeight - menu.clientHeight;
        }
    };
    useLayoutEffect(() => {
        if (!open)
            return;
        const update = () => {
            const rect = triggerRef.current?.getBoundingClientRect();
            if (!rect)
                return;
            const viewport = window.visualViewport;
            const top = viewport?.offsetTop || 0;
            const left = viewport?.offsetLeft || 0;
            const width = viewport?.width || window.innerWidth;
            const height = viewport?.height || window.innerHeight;
            const below = top + height - rect.bottom - 12;
            const above = rect.top - top - 12;
            const upwards = below < 220 && above > below;
            const menuWidth = Math.min(Math.max(rect.width, 150), width - 16);
            const nextPosition = {
                position: 'fixed', left: Math.max(left + 8, Math.min(rect.left, left + width - menuWidth - 8)),
                top: upwards ? undefined : rect.bottom + 6,
                bottom: upwards ? window.innerHeight - rect.top + 6 : undefined,
                width: menuWidth, maxHeight: Math.max(60, Math.min(360, upwards ? above : below)),
            };
            setPosition(previous => hasSameStyle(previous, nextPosition) ? previous : nextPosition);
        };
        // Position before paint on open; only batch later scroll/resize events.
        update();
        const frameTask = createFrameScheduler(update);
        const viewport = window.visualViewport;
        window.addEventListener('resize', frameTask.schedule);
        window.addEventListener('scroll', frameTask.schedule, true);
        viewport?.addEventListener('resize', frameTask.schedule);
        return () => {
            frameTask.cancel();
            window.removeEventListener('resize', frameTask.schedule);
            window.removeEventListener('scroll', frameTask.schedule, true);
            viewport?.removeEventListener('resize', frameTask.schedule);
        };
    }, [open]);
    useEffect(() => {
        if (!open || position.visibility === 'hidden')
            return;
        const active = menuRef.current?.querySelector('[aria-selected="true"]:not(:disabled)');
        if (active) {
            active.focus({ preventScroll: true });
            if (menuRef.current)
                menuRef.current.scrollTop = Math.max(0, active.offsetTop - 80);
        }
        else
            focusOption(0);
        const outside = (event) => {
            if (!rootRef.current?.contains(event.target) && !menuRef.current?.contains(event.target))
                closeCurrent.current();
        };
        document.addEventListener('pointerdown', outside);
        return () => document.removeEventListener('pointerdown', outside);
    }, [open, position.visibility]);
    return <div ref={rootRef} className={`custom-dropdown ${className}`.trim()} style={style}>
        {name && <input type="hidden" name={name} value={value} disabled={disabled}/>}
        <button ref={triggerRef} id={id} type="button" title={title} disabled={disabled || !items.length} className={`custom-dropdown-trigger ${open ? 'open' : ''}`} onClick={() => setOpen(current => !current)} aria-label={label} aria-labelledby={aria['aria-labelledby']} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? menuId : undefined} onKeyDown={event => {
            if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
                event.preventDefault();
                setOpen(true);
            }
            if (event.key === 'Escape' && open) {
                event.stopPropagation();
                close(true);
            }
        }}>
            <span className="custom-dropdown-value">{selected?.label ?? placeholder}</span>
            <svg className="custom-dropdown-chevron" width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg>
        </button>
        {open && !disabled && createPortal(<div ref={menuRef} id={menuId} className="custom-dropdown-menu calculator-event-dropdown" style={position} role="listbox" aria-label={label} onKeyDown={event => {
                event.stopPropagation();
                const buttons = Array.from(menuRef.current?.querySelectorAll('button:not(:disabled)') || []);
                const current = buttons.indexOf(document.activeElement);
                if (event.key === 'Escape') {
                    event.preventDefault();
                    close(true);
                }
                else if (event.key === 'Tab') {
                    close(true);
                }
                else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
                    event.preventDefault();
                    focusOption(event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : current + (event.key === 'ArrowDown' ? 1 : -1));
                }
                else if (event.key.length === 1 && event.key !== ' ') {
                    const now = Date.now();
                    searchRef.current = { text: (now - searchRef.current.time < 700 ? searchRef.current.text : '') + event.key.toLocaleLowerCase(), time: now };
                    const match = buttons.find(button => button.textContent?.trim().toLocaleLowerCase().startsWith(searchRef.current.text));
                    match?.focus({ preventScroll: true });
                }
            }}>
            {items.map(option => <button key={option.value} type="button" role="option" tabIndex={-1} disabled={option.disabled} className={String(option.value) === String(value) ? 'active' : ''} aria-selected={String(option.value) === String(value)} onClick={() => { onChange(String(option.value)); close(true); }}>
                <span>{option.label}</span>{String(option.value) === String(value) && <span aria-hidden="true">✓</span>}
            </button>)}
        </div>, document.body)}
    </div>;
}
