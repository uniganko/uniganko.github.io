// Synthesized chess sounds (no audio files): a marble piece sliding on a stone
// board, and a sharp stone "clac" for captures. Works with any BaseAudioContext,
// so the same code plays live and can render previews offline.

function noise_buffer(context, seconds) {
  const length = Math.ceil(context.sampleRate * seconds);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i++) {
    // Slightly smoothed white noise: grainy, like stone on stone.
    last = last * 0.55 + (Math.random() * 2 - 1) * 0.45;
    data[i] = last;
  }
  return buffer;
}

function stone_hit(context, output, start, pitch, volume) {
  // Short resonant impact: a filtered noise click plus two decaying partials.
  const click = context.createBufferSource();
  click.buffer = noise_buffer(context, 0.03);
  const click_filter = context.createBiquadFilter();
  click_filter.type = 'bandpass';
  click_filter.frequency.value = pitch * 1.6;
  click_filter.Q.value = 3;
  const click_gain = context.createGain();
  click_gain.gain.setValueAtTime(volume, start);
  click_gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.03);
  click.connect(click_filter).connect(click_gain).connect(output);
  click.start(start);
  click.stop(start + 0.04);

  for (const [ratio, level, decay] of [[1, 0.5, 0.07], [2.76, 0.22, 0.04]]) {
    const tone = context.createOscillator();
    tone.type = 'sine';
    tone.frequency.value = pitch * ratio;
    const tone_gain = context.createGain();
    tone_gain.gain.setValueAtTime(volume * level, start);
    tone_gain.gain.exponentialRampToValueAtTime(0.0001, start + decay);
    tone.connect(tone_gain).connect(output);
    tone.start(start);
    tone.stop(start + decay + 0.02);
  }
}

export function marble_slide(context, output, start = context.currentTime) {
  const duration = 0.24;
  const slide = context.createBufferSource();
  slide.buffer = noise_buffer(context, duration);
  const band = context.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = 0.9;
  band.frequency.setValueAtTime(900, start);
  band.frequency.linearRampToValueAtTime(1500, start + duration);
  const low = context.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.value = 3200;
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.32, start + 0.03);
  gain.gain.setValueAtTime(0.32, start + duration - 0.07);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  slide.connect(band).connect(low).connect(gain).connect(output);
  slide.start(start);
  slide.stop(start + duration + 0.02);
  // The piece settles on the board with a soft, low knock.
  stone_hit(context, output, start + duration - 0.02, 620, 0.35);
}

export function marble_capture(context, output, start = context.currentTime) {
  marble_slide(context, output, start);
  // Clac: stone hitting stone, a bright hit and a smaller bounce.
  const hit = start + 0.23;
  stone_hit(context, output, hit, 1900, 0.9);
  stone_hit(context, output, hit + 0.055, 2100, 0.35);
}
