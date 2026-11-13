// Adapted from sekai-statics/src/components/common/LoadingSpinner.tsx for the calculator.
import React from 'react';
// Look is defined in styles/components.css (.loading-spinner); a legacy color prop is ignored.
const LoadingSpinner = ({ size = '40px', color: _color = undefined }) => {
    return (<div className="loading-spinner-wrap">
            <div className="loading-spinner" style={{ width: size, height: size }} role="status" aria-label="불러오는 중"></div>
        </div>);
};
export default LoadingSpinner;
