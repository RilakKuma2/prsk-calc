import { calculateScore, generateMusicMeta, makeSkillWindows, skillPushExtension } from '../lib/liveScore';

// PERFECT windows from master ingameJudgeFrames (frames at 60fps), used when rules omit them.
const DEFAULT_PERFECT_FRAMES = {
    normal: [2.5, 2.5], normal_critical: [3.3, 3.3], flick: [2.5, 2.5], flick_critical: [3.5, 3.5],
    long: [2.5, 2.5], long_critical: [3.3, 3.3], long_end: [3.5, 4], long_end_critical: [3.5, 4],
    long_end_flick: [3.5, 4], long_end_flick_critical: [3.5, 4],
};
// Chart note type -> [judge type, judge type when it ends a hold]. Only these are judged at
// the player's input time: hold ticks/relays (3, 7, 9) are judged on time, and traces
// (10-15) touched early wait for their own time, so neither can be judged early.
const INPUT_JUDGE_TYPES = {
    1: ['normal'], 5: ['normal_critical'], 2: ['long', 'long_end'], 6: ['long_critical', 'long_end_critical'],
    4: ['flick', 'long_end_flick'], 8: ['flick_critical', 'long_end_flick_critical'],
};

// Worst AP timing: an input note whose PERFECT window crosses a skill edge is judged on the
// outside (early at the start, late at the end). Notes that stay inside however they are
// hit within PERFECT keep the skill. `slots` limits this to some activations.
export function skillDropOverrides(chart, rules, slots) {
    const frames = new Map(Object.entries(DEFAULT_PERFECT_FRAMES));
    for (const row of rules.judgeFrames ?? []) {
        if (Number.isFinite(row.perfectBefore) && Number.isFinite(row.perfectAfter)) {
            frames.set(row.ingameNoteType, [row.perfectBefore, row.perfectAfter]);
        }
    }
    const tails = new Set((chart.longNoteRanges ?? []).map(([, tail]) => Math.fround(tail)));
    const edges = chart.skills.flatMap((time, slot) => slots && !slots.has(slot) ? []
        : [{ start: Math.fround(time), end: Math.fround(time + 5) }]);
    const overrides = {};
    chart.notes.forEach((note, index) => {
        const judgeTypes = INPUT_JUDGE_TYPES[note.type];
        if (!judgeTypes) return;
        const time = Math.fround(note.time);
        // A head sharing its instant with another hold's tail keeps the wider window.
        const windows = (tails.has(time) ? judgeTypes : judgeTypes.slice(0, 1)).map(type => frames.get(type) ?? [0, 0]);
        const before = Math.max(...windows.map(([value]) => value)) / 60;
        const after = Math.max(...windows.map(([, value]) => value)) / 60;
        const early = edge => time < Math.fround(edge.start + before);
        const edge = edges.find(item => time >= item.start && time < item.end
            && (early(item) || time >= Math.fround(item.end - after)));
        if (!edge) return;
        overrides[index] = { offset: early(edge)
            ? Math.min(-before, edge.start - time - 1e-4) : Math.max(after, edge.end - time + 1e-4) };
    });
    return overrides;
}

// Explore the actual note accumulation for every distinct skill order (<=120).
// The leader always supplies the sixth activation, including after a permutation.
export function calculateNoteResult(prepared, chart, rules, input, mode, extraOptions = {}) {
    const skills = ['skillLeader', 'skillMember2', 'skillMember3', 'skillMember4', 'skillMember5'].map(key => Number(input[key]));
    const options = { power: Math.round(Number(input.totalPower)), mode, skills,
        skillPush: mode !== 'auto' && input.skillPush === true, ...extraOptions };
    if (mode === 'multi') {
        const delay = Math.max(0, Math.min(30000, Number(input.skillFeverDelayMs) || 0)) / 1000;
        options.skillDelay = delay;
        if (chart.fever) options.fever = { ...chart.fever,
            start: chart.fever.start + delay, end: chart.fever.end + delay };
    }
    if (input.orderedSkills) {
        const available = skills.map((value, index) => ({ value, index }));
        const order = input.orderedSkills.map(value => {
            const i = available.findIndex(item => item.value === value);
            if (i < 0) throw new Error('Invalid skill order');
            return available.splice(i, 1)[0].index;
        });
        if (order.length !== 5) throw new Error('Invalid skill order');
        return { score: calculateScore(prepared, { ...options, order: [...order, 0] }) };
    }
    let min = Infinity, max = -Infinity, minPermutation, maxPermutation;
    function visit(order, remaining) {
        if (!remaining.length) {
            const score = calculateScore(prepared, { ...options, order: [...order, 0] });
            if (score < min) { min = score; minPermutation = order.map(i => skills[i]); }
            if (score > max) { max = score; maxPermutation = order.map(i => skills[i]); }
            return;
        }
        const seen = new Set();
        remaining.forEach((index, position) => {
            if (seen.has(skills[index])) return;
            seen.add(skills[index]);
            visit([...order, index], remaining.filter((_, i) => i !== position));
        });
    }
    visit([], [0, 1, 2, 3, 4]);
    // These coefficients only feed the existing skill-coverage visualization.
    const meta = generateMusicMeta(chart, rules, { musicTime: 1, eventRate: 1 });
    const field = mode === 'multi' ? 'skill_score_multi' : 'skill_score_solo';
    return { min, max, minPermutation, maxPermutation,
        skillCoeffs: input.skillPush ? meta[`${field}_inclusive`] ?? meta[field] : meta[field],
        noteCalculated: true };
}

function orderedSkillWindows(chart, input, orderedSkills) {
    return makeSkillWindows(chart, [...orderedSkills, Number(input.skillLeader)], { order: [0, 1, 2, 3, 4, 5] });
}

// Compare one activation at a time against the same unsqueezed skill order.
// Keep full note accumulation, including the original float32 rounding.
function squeezeGains(prepared, chart, rules, input, orderedSkills) {
    const windows = orderedSkillWindows(chart, input, orderedSkills);
    const options = { power: Math.round(Number(input.totalPower)), mode: 'solo', windows };
    const baseline = calculateScore(prepared, options);
    return windows.map((window, index) => calculateScore(prepared, { ...options,
        windows: windows.map((item, i) => i === index
            ? { ...item, end: item.end + skillPushExtension(chart, rules, item.start) } : item),
    }) - baseline);
}

// Score lost when only one activation's edge notes miss (negative values).
function skillDropLosses(prepared, chart, rules, input, orderedSkills) {
    const windows = orderedSkillWindows(chart, input, orderedSkills);
    const options = { power: Math.round(Number(input.totalPower)), mode: 'solo', windows };
    const baseline = calculateScore(prepared, options);
    return windows.map((_, slot) => calculateScore(prepared, { ...options,
        judgmentOverrides: skillDropOverrides(chart, rules, new Set([slot])) }) - baseline);
}

export function calculateNoteVariants(prepared, chart, rules, input, mode) {
    const normal = calculateNoteResult(prepared, chart, rules, { ...input, skillPush: false }, mode);
    const squeezed = calculateNoteResult(prepared, chart, rules, { ...input, skillPush: true }, mode);
    if (mode === 'solo') {
        const normalOrder = input.orderedSkills ?? normal.maxPermutation;
        const squeezedOrder = input.orderedSkills ?? squeezed.maxPermutation;
        normal.skillPushGains = squeezeGains(prepared, chart, rules, input, normalOrder);
        squeezed.skillPushGains = JSON.stringify(normalOrder) === JSON.stringify(squeezedOrder)
            ? normal.skillPushGains : squeezeGains(prepared, chart, rules, input, squeezedOrder);
    }
    if (mode !== 'solo' || !input.precomputeSkillDrop) return { normal, squeezed };
    const dropped = calculateNoteResult(prepared, chart, rules, { ...input, skillPush: false }, mode,
        { judgmentOverrides: skillDropOverrides(chart, rules) });
    dropped.skillDropLosses = skillDropLosses(prepared, chart, rules, input, input.orderedSkills ?? dropped.maxPermutation);
    return { normal, squeezed, dropped };
}
