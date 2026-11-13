// KST/JST is UTC+9. Event previews become eligible at 15:00 the previous day.
export const getBannerRevealTime = startAt => {
    if (!startAt) return 0;
    const local = new Date(Number(startAt) + 9 * 3600 * 1000);
    return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - 1, 6);
};
