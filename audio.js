(function initAudio(global) {
/**
 * 零外部音频依赖的 Web Audio 八音盒合成器
 * 演奏温暖版《Happy Birthday to You》旋律 + 吹蜡烛微风音效 + 信封展开铃音
 */

const NOTE_FREQ = {
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  Bb4: 466.16,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
  A5: 880.0,
  // 伴奏低音
  F3: 174.61,
  G3: 196.0,
  A3: 220.0,
  Bb3: 233.08,
  C3: 130.81,
};

// [音符, 拍数, 伴奏和弦低音]
const HAPPY_BIRTHDAY_SCORE = [
  // Happy birthday to you
  ['C4', 0.75, null],
  ['C4', 0.25, null],
  ['D4', 1.0, 'F3'],
  ['C4', 1.0, 'A3'],
  ['F4', 1.0, 'C4'],
  ['E4', 2.0, 'G3'],
  // Happy birthday to you
  ['C4', 0.75, null],
  ['C4', 0.25, null],
  ['D4', 1.0, 'G3'],
  ['C4', 1.0, 'C3'],
  ['G4', 1.0, 'E4'],
  ['F4', 2.0, 'F3'],
  // Happy birthday dear friend
  ['C4', 0.75, null],
  ['C4', 0.25, null],
  ['C5', 1.0, 'F3'],
  ['A4', 1.0, 'A3'],
  ['F4', 1.0, 'C4'],
  ['E4', 1.0, 'Bb3'],
  ['D4', 1.5, 'Bb3'],
  // Happy birthday to you
  ['Bb4', 0.75, null],
  ['Bb4', 0.25, null],
  ['A4', 1.0, 'F3'],
  ['F4', 1.0, 'C4'],
  ['G4', 1.0, 'G3'],
  ['F4', 2.5, 'F3'],
];

class BirthdayAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.isMuted = false;
    this.isPlaying = false;
    this.loopTimer = null;
    this.beatDuration = 0.44; // 温暖舒缓八音盒节奏 (~136 BPM 3/4)
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.isMuted ? 0 : 0.42;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playBellNote(freq, startTime, duration, volume = 0.26) {
    if (!this.ctx || !this.masterGain) return;

    const osc = this.ctx.createOscillator();
    const harmonic = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);

    harmonic.type = 'sine';
    harmonic.frequency.setValueAtTime(freq * 2, startTime);

    const harmonicGain = this.ctx.createGain();
    harmonicGain.gain.setValueAtTime(0.18, startTime);
    harmonicGain.gain.exponentialRampToValueAtTime(0.001, startTime + duration * 0.7);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration + 0.35);

    osc.connect(gain);
    harmonic.connect(harmonicGain);
    harmonicGain.connect(gain);
    gain.connect(this.masterGain);

    osc.start(startTime);
    harmonic.start(startTime);
    osc.stop(startTime + duration + 0.4);
    harmonic.stop(startTime + duration + 0.4);
  }

  playPadBass(freq, startTime, duration) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(0.09, startTime + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration + 0.4);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.45);
  }

  schedulePhrase() {
    if (!this.isPlaying) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    let cursor = ctx.currentTime + 0.08;
    let totalSeconds = 0;

    for (const [note, beats, bass] of HAPPY_BIRTHDAY_SCORE) {
      const dur = beats * this.beatDuration;
      const freq = NOTE_FREQ[note];
      if (freq) {
        this.playBellNote(freq, cursor, dur, 0.25);
      }
      if (bass && NOTE_FREQ[bass]) {
        this.playPadBass(NOTE_FREQ[bass], cursor, dur * 1.4);
      }
      cursor += dur;
      totalSeconds += dur;
    }

    clearTimeout(this.loopTimer);
    this.loopTimer = setTimeout(() => {
      if (this.isPlaying) {
        this.schedulePhrase();
      }
    }, Math.max(500, (totalSeconds + 0.85) * 1000));
  }

  startMelody() {
    this.ensureContext();
    if (this.isPlaying) return;
    this.isPlaying = true;
    this.schedulePhrase();
  }

  stopMelody() {
    this.isPlaying = false;
    clearTimeout(this.loopTimer);
    this.loopTimer = null;
  }

  toggleMute() {
    this.isMuted = !this.isMuted;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(
        this.isMuted ? 0 : 0.42,
        this.ctx.currentTime,
        0.06
      );
    }
    return !this.isMuted;
  }

  isSoundOn() {
    return !this.isMuted;
  }

  /** 吹蜡烛微风呼气 + 许愿星光铃音 */
  playBlowEffect() {
    const ctx = this.ensureContext();
    if (!ctx || this.isMuted) return;

    const now = ctx.currentTime;
    // 1. 柔和吹气气流噪声
    const bufferSize = Math.floor(ctx.sampleRate * 0.48);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      data[i] = (Math.random() * 2 - 1) * 0.45;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(950, now);
    filter.frequency.exponentialRampToValueAtTime(340, now + 0.45);
    filter.Q.value = 1.6;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.linearRampToValueAtTime(0.32, now + 0.08);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.masterGain);
    noise.start(now);

    // 2. 温暖上升的许愿叮咚琶音
    const chimeNotes = [NOTE_FREQ.C5, NOTE_FREQ.E5, NOTE_FREQ.G5, NOTE_FREQ.A5];
    chimeNotes.forEach((f, idx) => {
      this.playBellNote(f, now + 0.25 + idx * 0.09, 0.55, 0.18);
    });
  }

  /** 信封展开庆典琶音 */
  playEnvelopeSparkle() {
    const ctx = this.ensureContext();
    if (!ctx || this.isMuted) return;
    const now = ctx.currentTime;
    const notes = [NOTE_FREQ.F4, NOTE_FREQ.A4, NOTE_FREQ.C5, NOTE_FREQ.F5, NOTE_FREQ.A5];
    notes.forEach((f, idx) => {
      this.playBellNote(f, now + idx * 0.065, 0.65, 0.16);
    });
  }
}

global.CyberCard = global.CyberCard || {};
global.CyberCard.audioEngine = new BirthdayAudioEngine();
})(window);
