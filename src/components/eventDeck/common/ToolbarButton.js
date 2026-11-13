// Adapted from sekai-statics/src/components/common/ToolbarButton.tsx for the calculator.
import React from 'react';
import './ToolbarButton.css';
/** Shared toolbar actions and independent on/off options. */
export default function ToolbarButton({ pressed, tone = 'neutral', appearance = 'outline', shape = 'rounded', children, className = '', type = 'button', ...props }) {
    return <button {...props} type={type} aria-pressed={pressed} data-tone={tone} data-appearance={appearance} data-shape={shape} className={`toolbar-button ${className}`.trim()}>
        {children}
    </button>;
}
