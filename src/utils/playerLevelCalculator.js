import playerLevels from '../data/player_levels.json';

export const MAX_PLAYER_LEVEL = 800;
// Game master boosts.json: EXP and event-point rates diverge above five energy.
export const PLAYER_EXP_MULTIPLIERS = [1, 5, 10, 15, 20, 25, 26, 27, 28, 29, 30];
export const PLAYER_RANK_EXP = { S: 320, A: 280, B: 240, C: 200 };

export function getPlayerExpPerLive(rank, energy) {
    return (PLAYER_RANK_EXP[rank] ?? 0) * (PLAYER_EXP_MULTIPLIERS[energy] ?? 0);
}

export function getPlayerLevelExp(level) {
    const row = playerLevels.find(({ range }) => {
        const [start, end = start] = range.split('~').map(Number);
        return level >= start && level <= end;
    });
    return row?.exp ?? null;
}

// Only count level-ups reachable with the available energy and plays.
export function getLevelUpEnergy(energyBudget, energy, rank, currentLevel, remainingExp, maxPlays = Infinity) {
    let level = Number(currentLevel);
    let remaining = Number(remainingExp);
    const xpPerLive = getPlayerExpPerLive(rank, energy);
    if (!Number.isInteger(level) || level < 1 || remainingExp === '' || !Number.isFinite(remaining)
        || remaining < 0 || xpPerLive <= 0) return 0;
    // A play target bounds zero-energy runs (Kizuna). An energy budget alone cannot.
    if (Number(energy) === 0 && !Number.isFinite(maxPlays)) return 0;

    let bonus = 0;
    let spent = 0;
    let plays = 0;
    while (level < MAX_PLAYER_LEVEL) {
        const runs = Math.max(0, Math.ceil(remaining / xpPerLive));
        spent += runs * energy;
        plays += runs;
        if (spent > energyBudget + bonus || plays > maxPlays) break;
        bonus += 10;
        level++;
        remaining += (getPlayerLevelExp(level) ?? 0) - runs * xpPerLive;
    }
    return bonus;
}

export function calculatePlayerLevel({ current, target, remaining = '', rank = 'S', energy = 5 }) {
    if ([current, target, energy].some(value => value === '' || value == null)) return null;
    const from = Number(current);
    const to = Number(target);
    const fire = Number(energy);
    const fullExp = getPlayerLevelExp(from);
    const left = remaining === '' ? (fullExp ?? 0) : Number(remaining);
    if (![from, to, fire, left].every(Number.isInteger)
        || from < 1 || to < from || to > MAX_PLAYER_LEVEL
        || fire < 0 || fire > 10 || !PLAYER_RANK_EXP[rank]
        || left < 0 || left > (fullExp ?? 0)) return null;
    let required = to === from ? 0 : left;
    for (let level = from + 1; level < to; level += 1) {
        const exp = getPlayerLevelExp(level);
        if (exp == null) return null;
        required += exp;
    }
    const perLive = getPlayerExpPerLive(rank, fire);
    const runs = Math.ceil(required / perLive);
    return { required, perLive, runs, spent: runs * fire };
}
