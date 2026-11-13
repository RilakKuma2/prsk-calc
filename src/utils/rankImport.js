// A scanned current rank is a baseline, not a guess at unrecorded missions.
// Subsequent mission edits and planned additions contribute their EXP delta.
export function importedRankTotal(levels, baseline, missionTotal, baselineMissionTotal) {
    const level=levels.find(row=>row.levelType==='character'&&row.level===baseline?.rank);
    if(baseline?.reconciled)return missionTotal;
    if(!level||!Number.isInteger(baseline.rankExp)||baseline.rankExp<0||baseline.rankExp>10)return missionTotal;
    return Math.max(0,level.totalExp+baseline.rankExp+missionTotal-baselineMissionTotal);
}
