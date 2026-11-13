// Adapted from sekai-statics/src/utils/frameScheduler.js for the calculator.
/** Coalesce event bursts. cancel() also prevents late callbacks after cleanup. */
export function createFrameScheduler(callback, host = window) {
    let frame = null;
    let disposed = false;
    return {
        schedule() {
            if (disposed || frame !== null) return;
            frame = host.requestAnimationFrame(() => {
                frame = null;
                if (!disposed) callback();
            });
        },
        cancel() {
            disposed = true;
            if (frame !== null) host.cancelAnimationFrame(frame);
            frame = null;
        },
    };
}

/** Preserve state identity when every computed CSS value is unchanged. */
export function hasSameStyle(previous, next) {
    const keys = Object.keys(next);
    return Object.keys(previous).length === keys.length
        && keys.every(key => Object.prototype.hasOwnProperty.call(previous, key)
            && Object.is(previous[key], next[key]));
}
