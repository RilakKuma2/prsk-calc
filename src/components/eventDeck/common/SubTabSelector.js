// Adapted from sekai-statics/src/components/common/SubTabSelector.tsx for the calculator.
// @ts-nocheck
import React, { useRef, useEffect } from 'react';
// Visual style lives in styles/components.css (.sub-tab-*); a legacy activeColor prop is ignored.
const SubTabSelector = ({ tabs, activeTab, onTabChange, activeColor: _activeColor = undefined, style = {}, scrollToTopOnChange = true }) => {
    const containerRef = useRef(null);
    const tabsRef = useRef({});
    // Scroll active tab to center
    useEffect(() => {
        if (containerRef.current && tabsRef.current[activeTab]) {
            const container = containerRef.current;
            const activeElement = tabsRef.current[activeTab];
            const containerWidth = container.offsetWidth;
            const tabLeft = activeElement.offsetLeft;
            const tabWidth = activeElement.offsetWidth;
            container.scrollTo({
                left: tabLeft - (containerWidth / 2) + (tabWidth / 2),
                behavior: 'smooth'
            });
        }
    }, [activeTab]);
    const handleTabClick = (tabValue) => {
        if (scrollToTopOnChange) {
            const scrollTarget = containerRef.current?.closest('.modal-content, .visual-viewport-modal-surface, [role="dialog"], .scrollable-container, .event-modal, .card-detail-modal');
            if (scrollTarget) {
                scrollTarget.scrollTo(0, 0);
            }
            window.scrollTo(0, 0);
            if (document.documentElement)
                document.documentElement.scrollTop = 0;
            if (document.body)
                document.body.scrollTop = 0;
        }
        onTabChange(tabValue);
    };
    return (<div className="sub-tab-container" ref={containerRef} role="tablist" style={style}>
            {tabs.map((tab) => (<button type="button" role="tab" aria-selected={activeTab === tab.value} ref={el => tabsRef.current[tab.value] = el} key={tab.value} onClick={() => handleTabClick(tab.value)} className={`sub-tab-button ${activeTab === tab.value ? 'active' : ''}`}>
                    {tab.label}
                </button>))}

        </div>);
};
export default React.memo(SubTabSelector);
