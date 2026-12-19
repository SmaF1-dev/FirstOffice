const cues = {
  click: ['32', .045, 0],
  dialogue: ['03', .055, 1],
  confirm: ['31', .08, 2],
  notice: ['41', .085, 2],
  shiftStart: ['22', .075, 2],
  shiftReport: ['26', .08, 3],
  award: ['26', .10, 3],
  release: ['26', .12, 4],
  delayed: ['47', .095, 4],
  typing: ['20', .052, 0, 'work'],
  deskTap: ['34', .036, 0, 'work'],
  footstep: ['34', .14, 0, 'steps'],
  eventRoll: ['04', .22, 3],
  water: ['41', .055, 2],
  bed: ['24', .032, 1],
  dream: ['23', .055, 1],
  drawer: ['39', .065, 1],
  paper: ['19', .12, 1],
  door: ['21', .055, 1],
  voiceMidA: ['bleep003.wav', .055, 0, 'speech'],
  voiceMidB: ['bleep006.wav', .055, 0, 'speech'],
  voiceLowA: ['bleep013.wav', .055, 0, 'speech'],
  voiceLowB: ['bleep016.wav', .055, 0, 'speech'],
  voiceHighA: ['bleep023.wav', .055, 0, 'speech'],
  voiceHighB: ['bleep026.wav', .055, 0, 'speech'],
};

const speechVoices = [
  ['voiceLowA', 'voiceLowB', .97],
  ['voiceMidA', 'voiceMidB', 1.07],
  ['voiceMidA', 'voiceMidB', .91],
  ['voiceHighA', 'voiceHighB', .95],
  ['voiceHighA', 'voiceHighB', 1.10],
  ['voiceLowA', 'voiceLowB', 1.04],
];

export function makeStudioAudio(settings) {
  const music = new Audio();
  music.preload = 'none';
  music.loop = true;
  music.src = new URL('../assets/zephiramusic-lo-fi-opener-598428.mp3', import.meta.url).href;
  music.volume = 0;
  let musicLevel = 1;
  let fade;
  let musicTarget;
  let context;
  let effects;
  const playing = new Map();
  const pending = new Map();
  const samples = new Map();
  let speechTimer;

  function syncMusic() {
    if (!settings.music || !settings.musicVolume) {
      cancelAnimationFrame(fade);
      musicTarget = undefined;
      music.pause();
      music.volume = 0;
      return;
    }
    const start = music.volume;
    const target = .28 * settings.musicVolume / 100 * musicLevel;
    if (music.paused) void music.play().catch(() => {});
    if (musicTarget === target) return;
    musicTarget = target;
    cancelAnimationFrame(fade);
    if (start === target) return;
    const time = performance.now();
    function ramp(now) {
      const progress = Math.max(0, Math.min(1, (now - time) / 550));
      music.volume = start + (target - start) * progress;
      if (progress < 1) fade = requestAnimationFrame(ramp);
    }
    fade = requestAnimationFrame(ramp);
  }

  function setMusicLevel(level) {
    if (musicLevel === level) return;
    musicLevel = level;
    syncMusic();
  }

  function sample(id) {
    if (!samples.has(id)) {
      const file = /^\d{2}$/.test(id) ? `DM-CGS-${id}.wav` : id;
      const directory = id.startsWith('bleep') ? 'dialogue-bleeps' : 'dustyroom';
      const url = new URL(`../assets/${directory}/${file}`, import.meta.url);
      const data = fetch(url).then(response => {
        if (!response.ok) throw new Error('Sound unavailable');
        return response.arrayBuffer();
      }).then(buffer => context.decodeAudioData(buffer)).catch(() => {
        samples.delete(id);
        return null;
      });
      samples.set(id, data);
    }
    return samples.get(id);
  }

  function syncEffects() {
    if (effects) effects.gain.value = settings.clickSounds ? settings.clickVolume / 50 : 0;
  }

  function unlockEffects() {
    if (context?.state === 'running') return;
    if (!settings.clickSounds || !settings.clickVolume || !window.AudioContext) return;
    try {
      if (!context) {
        context = new window.AudioContext();
        effects = context.createGain();
        effects.connect(context.destination);
        syncEffects();
        for (const [id] of Object.values(cues)) void sample(id);
      }
      void context.resume().catch(() => {});
    } catch { /* Audio availability depends on the browser. */ }
  }

  async function play(name, { pan = 0, rate = 1, strength = 1, voice, offset = 0, duration } = {}) {
    if (!settings.clickSounds || !settings.clickVolume || !context || document.hidden) return;
    const [id, volume, priority, channel = 'foreground'] = cues[name];
    const lane = voice ?? channel;
    const now = performance.now();
    const current = playing.get(lane);
    if (current && now < current.until && current.priority > priority) return;
    const waiting = pending.get(lane);
    if (waiting && now - waiting.time < 250 && waiting.priority > priority) return;
    const cue = { time: now, priority };
    pending.set(lane, cue);
    const buffer = await sample(id);
    if (pending.get(lane) !== cue) return;
    pending.delete(lane);
    if (!buffer || document.hidden || performance.now() - now > (name === 'eventRoll' ? 100 : 250) ||
        !settings.clickSounds || !settings.clickVolume || context.state !== 'running') return;

    playing.get(lane)?.source.stop();
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    gain.gain.value = volume * strength;
    const panner = pan ? context.createStereoPanner?.() : undefined;
    if (panner) {
      panner.pan.value = pan;
      gain.connect(panner).connect(effects);
    } else gain.connect(effects);
    source.connect(gain);
    const length = duration ?? buffer.duration - offset;
    playing.set(lane, { source, priority, until: performance.now() + length / rate * 1000 });
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      panner?.disconnect();
      if (playing.get(lane)?.source === source) playing.delete(lane);
    };
    source.start(0, offset, length);
  }

  function speak(line, speaker, pan) {
    clearTimeout(speechTimer);
    pending.delete('speech');
    const previous = playing.get('speech');
    if (previous) {
      playing.delete('speech');
      previous.source.stop();
    }
    if (!line || !settings.clickSounds || !settings.clickVolume) return;

    const [first, second, pitch] = speechVoices[speaker] ?? speechVoices[2];
    const tokens = line.toLowerCase().match(/[\p{L}\p{N}]+|[,.!?;:…—]+/gu) ?? [];
    const beats = [];
    let time = 0;
    for (const token of tokens) {
      if (!/^[\p{L}\p{N}]/u.test(token)) {
        time += /[.!?…]/.test(token) ? 160 : 90;
        if (token.includes('?') && beats.length) beats.at(-1).rate *= 1.12;
        continue;
      }
      const syllables = token.match(/[аеёиоуыэюяaeiouy]/gu) ?? [token[0]];
      for (const vowel of syllables) {
        const variation = (vowel.codePointAt(0) + beats.length) % 5;
        beats.push({ at: time, cue: variation < 3 ? first : second, rate: pitch * (.92 + variation * .04) });
        time += 83 + variation * 5;
      }
      time += 38;
    }
    const pace = Math.min(1, 2000 / Math.max(1, time));
    function next(index) {
      const beat = beats[index];
      if (!beat || document.hidden || !settings.clickSounds || !settings.clickVolume) return;
      void play(beat.cue, { pan, rate: beat.rate, strength: index % 3 === 0 ? 1 : .82 });
      if (beats[index + 1]) {
        speechTimer = setTimeout(() => next(index + 1), (beats[index + 1].at - beat.at) * pace);
      }
    }
    next(0);
  }

  function melody() {
    if (!context || !settings.clickSounds || !settings.clickVolume) return;
    const start = context.currentTime;
    for (const [i, pitch] of [0, 4, 7, 12, 9, 7, 4, 0].entries()) {
      const tone = context.createOscillator(), envelope = context.createGain();
      const at = start + i * .3;
      tone.frequency.value = 261.63 * 2 ** (pitch / 12);
      envelope.gain.setValueAtTime(0, at);
      envelope.gain.linearRampToValueAtTime(.065, at + .015);
      envelope.gain.exponentialRampToValueAtTime(.0001, at + .55);
      tone.connect(envelope).connect(effects);
      tone.start(at);
      tone.stop(at + .56);
    }
  }
  return { syncMusic, setMusicLevel, syncEffects, unlockEffects, play, speak, melody };
}
