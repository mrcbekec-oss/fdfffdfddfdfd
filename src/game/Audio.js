class GameAudio {
  constructor() {
    this.ctx = null;
  }

  init() {
    if (this.ctx) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      this.ctx = new AudioContextClass();
    }
  }

  resume() {
    this.init();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  playClassic() {
    if (!this.ctx) return;
    this.resume();
    const now = this.ctx.currentTime;

    // Pop sound (sine wave)
    const osc = this.ctx.createOscillator();
    const gainOsc = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(450, now);
    osc.frequency.exponentialRampToValueAtTime(100, now + 0.1);
    
    gainOsc.gain.setValueAtTime(0.4, now);
    gainOsc.gain.exponentialRampToValueAtTime(0.01, now + 0.1);

    osc.connect(gainOsc);
    gainOsc.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);

    // Noise crack
    const noise = this.createNoiseBuffer();
    if (noise) {
      const noiseNode = this.ctx.createBufferSource();
      noiseNode.buffer = noise;
      
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1200, now);

      const gainNoise = this.ctx.createGain();
      gainNoise.gain.setValueAtTime(0.3, now);
      gainNoise.gain.exponentialRampToValueAtTime(0.01, now + 0.08);

      noiseNode.connect(filter);
      filter.connect(gainNoise);
      gainNoise.connect(this.ctx.destination);
      noiseNode.start(now);
      noiseNode.stop(now + 0.08);
    }
  }

  playVandal() {
    if (!this.ctx) return;
    this.resume();
    const now = this.ctx.currentTime;

    // Heavy punch (sawtooth wave)
    const osc = this.ctx.createOscillator();
    const gainOsc = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(60, now + 0.15);
    
    const filterOsc = this.ctx.createBiquadFilter();
    filterOsc.type = 'lowpass';
    filterOsc.frequency.setValueAtTime(300, now);

    gainOsc.gain.setValueAtTime(0.5, now);
    gainOsc.gain.exponentialRampToValueAtTime(0.01, now + 0.15);

    osc.connect(filterOsc);
    filterOsc.connect(gainOsc);
    gainOsc.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);

    // Crack (noise)
    const noise = this.createNoiseBuffer();
    if (noise) {
      const noiseNode = this.ctx.createBufferSource();
      noiseNode.buffer = noise;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(800, now);

      const gainNoise = this.ctx.createGain();
      gainNoise.gain.setValueAtTime(0.5, now);
      gainNoise.gain.exponentialRampToValueAtTime(0.01, now + 0.12);

      noiseNode.connect(filter);
      filter.connect(gainNoise);
      gainNoise.connect(this.ctx.destination);
      noiseNode.start(now);
      noiseNode.stop(now + 0.12);
    }
  }

  playReload() {
    if (!this.ctx) return;
    this.resume();
    const now = this.ctx.currentTime;

    // Click 1 (Magazine out)
    this.playClick(now, 600, 0.06);

    // Click 2 (Magazine in)
    this.playClick(now + 0.4, 400, 0.08);

    // Click 3 (Slide pull)
    this.playClick(now + 0.8, 800, 0.05);
    this.playClick(now + 0.9, 500, 0.06);
  }

  playClick(time, freq, duration) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    osc.frequency.exponentialRampToValueAtTime(freq / 2, time + duration);

    gain.gain.setValueAtTime(0.15, time);
    gain.gain.exponentialRampToValueAtTime(0.005, time + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(time);
    osc.stop(time + duration);
  }

  playDash() {
    if (!this.ctx) return;
    this.resume();
    const now = this.ctx.currentTime;
    const duration = 0.3;

    // High speed whoosh
    const noise = this.createNoiseBuffer();
    if (noise) {
      const noiseNode = this.ctx.createBufferSource();
      noiseNode.buffer = noise;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(500, now);
      filter.frequency.exponentialRampToValueAtTime(3000, now + duration);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.4, now);
      gain.gain.linearRampToValueAtTime(0.6, now + duration * 0.3);
      gain.gain.exponentialRampToValueAtTime(0.01, now + duration);

      noiseNode.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      noiseNode.start(now);
      noiseNode.stop(now + duration);
    }
  }

  playSageWall() {
    if (!this.ctx) return;
    this.resume();
    const now = this.ctx.currentTime;
    const duration = 0.5;

    // Cracking ice sound (low frequency sweep + noise)
    const osc = this.ctx.createOscillator();
    const gainOsc = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.linearRampToValueAtTime(40, now + duration);

    gainOsc.gain.setValueAtTime(0.3, now);
    gainOsc.gain.exponentialRampToValueAtTime(0.01, now + duration);

    osc.connect(gainOsc);
    gainOsc.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);

    const noise = this.createNoiseBuffer();
    if (noise) {
      const noiseNode = this.ctx.createBufferSource();
      noiseNode.buffer = noise;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(400, now);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + duration);

      noiseNode.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      noiseNode.start(now);
      noiseNode.stop(now + duration);
    }
  }

  playSmoke() {
    if (!this.ctx) return;
    this.resume();
    const now = this.ctx.currentTime;
    const duration = 0.8;

    // Heavy bass rumble
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(80, now);
    osc.frequency.linearRampToValueAtTime(40, now + duration);

    gain.gain.setValueAtTime(0.5, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);

    // Air hiss
    const noise = this.createNoiseBuffer();
    if (noise) {
      const noiseNode = this.ctx.createBufferSource();
      noiseNode.buffer = noise;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(300, now);

      const gainNoise = this.ctx.createGain();
      gainNoise.gain.setValueAtTime(0.3, now);
      gainNoise.gain.exponentialRampToValueAtTime(0.01, now + duration);

      noiseNode.connect(filter);
      filter.connect(gainNoise);
      gainNoise.connect(this.ctx.destination);
      noiseNode.start(now);
      noiseNode.stop(now + duration);
    }
  }

  playSpikeBeep(isFast = false) {
    if (!this.ctx) return;
    this.resume();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(isFast ? 1300 : 900, now);
    
    // Quick double beep if fast
    const duration = isFast ? 0.05 : 0.12;

    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  playDefuseHum() {
    if (!this.ctx) return null;
    this.resume();
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);

    // Add vibrato/LFO
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = 8; // 8 Hz LFO
    lfoGain.gain.value = 5; // Modulate freq by 5Hz

    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    gain.gain.setValueAtTime(0.15, now);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    
    lfo.start(now);
    osc.start(now);

    return {
      stop: () => {
        const stopTime = this.ctx.currentTime;
        gain.gain.setValueAtTime(gain.gain.value, stopTime);
        gain.gain.exponentialRampToValueAtTime(0.001, stopTime + 0.1);
        setTimeout(() => {
          try {
            osc.stop();
            lfo.stop();
          } catch(e){}
        }, 150);
      }
    };
  }

  playExplosion() {
    if (!this.ctx) return;
    this.resume();
    const now = this.ctx.currentTime;
    const duration = 2.5;

    // Sub rumble
    const osc = this.ctx.createOscillator();
    const gainOsc = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(90, now);
    osc.frequency.exponentialRampToValueAtTime(10, now + duration);
    
    gainOsc.gain.setValueAtTime(0.8, now);
    gainOsc.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gainOsc);
    gainOsc.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);

    // Heavy white noise
    const noise = this.createNoiseBuffer();
    if (noise) {
      const noiseNode = this.ctx.createBufferSource();
      noiseNode.buffer = noise;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(150, now);
      filter.frequency.exponentialRampToValueAtTime(20, now + duration);

      const gainNoise = this.ctx.createGain();
      gainNoise.gain.setValueAtTime(1.0, now);
      gainNoise.gain.exponentialRampToValueAtTime(0.001, now + duration);

      noiseNode.connect(filter);
      filter.connect(gainNoise);
      gainNoise.connect(this.ctx.destination);
      noiseNode.start(now);
      noiseNode.stop(now + duration);
    }
  }

  playHitmarker() {
    if (!this.ctx) return;
    this.resume();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(2200, now);
    osc.frequency.setValueAtTime(1800, now + 0.015);

    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  playRoundWin() {
    if (!this.ctx) return;
    this.resume();
    const now = this.ctx.currentTime;
    
    // Major chords
    this.playTone(now, 523.25, 'triangle', 0.25, 0.15); // C5
    this.playTone(now + 0.15, 659.25, 'triangle', 0.25, 0.15); // E5
    this.playTone(now + 0.3, 783.99, 'triangle', 0.25, 0.15); // G5
    this.playTone(now + 0.45, 1046.5, 'triangle', 0.6, 0.2); // C6
  }

  playRoundLose() {
    if (!this.ctx) return;
    this.resume();
    const now = this.ctx.currentTime;

    // Minor chords/descending tones
    this.playTone(now, 440.0, 'sawtooth', 0.25, 0.15); // A4
    this.playTone(now + 0.15, 415.3, 'sawtooth', 0.25, 0.15); // G#4
    this.playTone(now + 0.3, 349.23, 'sawtooth', 0.25, 0.15); // F4
    this.playTone(now + 0.45, 293.66, 'sawtooth', 0.6, 0.2); // D4
  }

  playTone(time, freq, type, duration, volume) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(time);
    osc.stop(time + duration);
  }

  createNoiseBuffer() {
    if (!this.ctx) return null;
    const bufferSize = this.ctx.sampleRate * 2; // 2 seconds
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }
}

export const audio = new GameAudio();
