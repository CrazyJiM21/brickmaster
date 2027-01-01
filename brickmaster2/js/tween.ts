type Curve = (t: number) => number;
interface Options {
    duration?: number; delay?: number; ease?: Curve;
    update?: ((eased: number, raw: number) => void) | null;
    done?: (() => void) | null;
}
export type Animation = ReturnType<typeof addTween>;

function addTween({ duration = 300, delay = 0, ease = Ease.outCubic, update = null, done = null }: Options) {
    return { start: performance.now() + delay, duration, ease, update, done, cancelled: false };
}

/*
 * Tween: a tiny animation helper driven by the main loop (see main.ts).
 * Tween.add({ duration, delay, ease, update(eased, raw), done }) returns a handle for Tween.cancel().
 */
export const Ease = {
    linear: (t: number) => t,
    inCubic: (t: number) => t * t * t,
    outCubic: (t: number) => 1 - Math.pow(1 - t, 3),
    inOutCubic: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    outBack: (t: number) => {
        const c1 = 1.70158, c3 = c1 + 1;
        return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    },
    outBounce: (t: number) => {
        const n = 7.5625, d = 2.75;
        if (t < 1 / d) return n * t * t;
        if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
        if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
        return n * (t -= 2.625 / d) * t + 0.984375;
    }
};

export const Tween = (() => {
    const active: Animation[] = [];

    function add(options: Options) {
        const tween = addTween(options);
        active.push(tween);
        return tween;
    }

    function cancel(tween: Animation|null) {
        if (tween) tween.cancelled = true;
    }

    function tick(now: number) {
        for (let i = active.length - 1; i >= 0; i--) {
            const tween = active[i];
            if (tween.cancelled) { active.splice(i, 1); continue; }
            if (now < tween.start) continue;
            const raw = Math.min(1, (now - tween.start) / tween.duration);
            if (tween.update) tween.update(tween.ease(raw), raw);
            if (raw >= 1) {
                active.splice(i, 1);
                if (tween.done) tween.done();
            }
        }
    }

    return { add, cancel, tick };
})();
