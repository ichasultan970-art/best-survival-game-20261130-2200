// Pure Web Audio procedural sound effects engine with mute support and safe fallback.

export function createAudioEngine() {
  let ctx = null;
  let muted = false;

  function ensureContext() {
    if (muted) return null;
    if (!ctx && typeof window !== 'undefined') {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (Ctor) {
        try {
          ctx = new Ctor();
        } catch {
          return null;
        }
      }
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freqStart, freqEnd, dur, type = 'triangle', gainPeak = 0.08) {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + dur);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  return {
    unlock() {
      ensureContext();
    },
    isMuted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    playSwing() {
      tone(290, 120, 0.11, 'sine', 0.06);
    },
    playChop() {
      tone(155, 68, 0.09, 'square', 0.07);
    },
    playClink() {
      tone(780, 520, 0.12, 'triangle', 0.075);
    },
    playRustle() {
      tone(420, 260, 0.08, 'sine', 0.045);
    },
    playPickup() {
      tone(520, 760, 0.09, 'sine', 0.055);
    },
    playBuild() {
      tone(190, 95, 0.14, 'triangle', 0.09);
      setTimeout(() => tone(260, 180, 0.1, 'sine', 0.06), 45);
    },
    playRoast() {
      tone(340, 480, 0.16, 'triangle', 0.065);
    },
    playEat() {
      tone(300, 420, 0.12, 'sine', 0.06);
    },
    playHit() {
      tone(195, 72, 0.12, 'sawtooth', 0.08);
    },
    playHurt() {
      tone(140, 55, 0.18, 'sawtooth', 0.1);
    },
    playSnort() {
      tone(125, 82, 0.15, 'sawtooth', 0.055);
    },
    playDash() {
      tone(360, 160, 0.11, 'sine', 0.05);
    },
    playChime(isDawn) {
      if (isDawn) {
        tone(440, 554, 0.28, 'sine', 0.055);
        setTimeout(() => tone(659, 659, 0.34, 'sine', 0.05), 110);
      } else {
        tone(330, 247, 0.32, 'triangle', 0.055);
      }
    },
  };
}
