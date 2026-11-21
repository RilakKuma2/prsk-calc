// Adapted from sekai-statics/src/components/common/FloatingModalCloseButton.tsx for the calculator.
import React from 'react';
import { useEventDeckText } from '../i18n';
const FloatingModalCloseButton = React.forwardRef(({ onClick, ariaLabel: suppliedLabel, sticky = false, className = '', }, ref) => {
    const { tr } = useEventDeckText();
    const ariaLabel = suppliedLabel || tr('닫기');
    const buttonRef = React.useRef(null);
    React.useLayoutEffect(() => {
        const button = buttonRef.current;
        const parent = button?.parentElement;
        if (!sticky || !button || !parent)
            return;
        const updateInsets = () => {
            const style = getComputedStyle(parent);
            button.style.setProperty('--close-parent-top', style.paddingTop);
            button.style.setProperty('--close-parent-right', style.paddingRight);
            button.style.setProperty('--close-parent-gap', style.display === 'flex' ? `${parseFloat(style.rowGap) || 0}px` : '0px');
        };
        updateInsets();
        const observer = new ResizeObserver(updateInsets);
        observer.observe(parent);
        window.addEventListener('resize', updateInsets);
        return () => {
            observer.disconnect();
            window.removeEventListener('resize', updateInsets);
        };
    }, [sticky]);
    return (<button ref={(node) => {
            buttonRef.current = node;
            if (typeof ref === 'function')
                ref(node);
            else if (ref)
                ref.current = node;
        }} type="button" className={`floating-modal-close ${sticky ? 'is-sticky' : 'is-absolute'} ${className}`.trim()} onClick={onClick} aria-label={ariaLabel}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>
    </button>);
});
FloatingModalCloseButton.displayName = 'FloatingModalCloseButton';
export default React.memo(FloatingModalCloseButton);
