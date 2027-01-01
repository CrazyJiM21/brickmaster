interface Tone { type?: OscillatorType; volume?: number; at?: number; slideTo?: number | null }
/*
 * Sfx: sound effects synthesised with WebAudio, so the game needs no audio files.
 * The audio context is created on the first user gesture (browsers require that).
 */
export const Sfx = (() => {
    let ctx: AudioContext | null = null;
    let master: GainNode;
    let enabled = true;

    function context() {
        if (!enabled) return null;
        if (!ctx) {
            const AudioCtx = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
            if (!AudioCtx) return null;
            ctx = new AudioCtx();
            master = ctx.createGain();
            master.gain.value = 0.35;
            master.connect(ctx.destination);
        }
        if (ctx.state === 'suspended') ctx.resume();
        return ctx;
    }

    function tone(freq: number, duration: number, { type = 'sine', volume = 0.3, at = 0, slideTo = null }: Tone = {}) {
        const ac = context();
        if (!ac) return;
        const t0 = ac.currentTime + at;
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, t0);
        if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + duration);
        gain.gain.setValueAtTime(volume, t0);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
        osc.connect(gain);
        gain.connect(master);
        osc.start(t0);
        osc.stop(t0 + duration + 0.02);
    }

    function noise(duration: number, { volume = 0.3, at = 0, freq = 3000 } = {}) {
        const ac = context();
        if (!ac) return;
        const t0 = ac.currentTime + at;
        const buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate * duration), ac.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
        const source = ac.createBufferSource();
        source.buffer = buffer;
        const filter = ac.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = freq;
        const gain = ac.createGain();
        gain.gain.value = volume;
        source.connect(filter);
        filter.connect(gain);
        gain.connect(master);
        source.start(t0);
    }

    return {
        unlock: context,
        setEnabled(on: boolean) { enabled = on; },
        // A piece snaps into place. The pitch varies a little so a row of clicks does not sound mechanical.
        click() {
            noise(0.035, { volume: 0.5, freq: 2600 + Math.random() * 1200 });
            tone(1100 + Math.random() * 300, 0.05, { type: 'square', volume: 0.08 });
        },
        // A piece lands in the tray.
        tick() { noise(0.03, { volume: 0.22, freq: 1800 + Math.random() * 1500 }); },
        pick() { tone(620, 0.06, { volume: 0.12, slideTo: 880 }); },
        miss() { tone(170, 0.2, { type: 'triangle', volume: 0.3, slideTo: 80 }); },
        step() {
            tone(660, 0.12, { volume: 0.18 });
            tone(990, 0.18, { volume: 0.18, at: 0.09 });
        },
        fanfare() {
            [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, { type: 'triangle', volume: 0.25, at: i * 0.11 }));
            tone(1319, 0.5, { type: 'triangle', volume: 0.22, at: 0.46 });
        }
    };
})();
