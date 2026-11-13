import React from 'react';
import SupportCardThumbnail from '../common/SupportCardThumbnail';

// Keep the calculator's card image/level rendering in the copied result layout.
export default function CardThumbnail({ card, masterRank, skillLevel }) {
    return <SupportCardThumbnail card={card} compact showLevels showSkillBadge masterRank={masterRank} skillLevel={skillLevel} />;
}
