const cues = {
  click: ['32', .045, 0],
  dialogue: ['03', .055, 1],
  confirm: ['31', .08, 2],
  notice: ['41', .085, 2],
  shiftStart: ['22', .075, 2],
  shiftReport: ['shift-report.wav', .09, 3],
  award: ['26', .10, 3],
  release: ['26', .12, 4],
  delayed: ['47', .095, 4],
  typing: ['20', .052, 0, 'work'],
  deskTap: ['34', .036, 0, 'work'],
  footstep: ['concrete-footsteps.mp3', .525, 0, 'steps'],
  jump: ['30', .075, 0, 'jump'],
  eventRoll: ['04', .22, 3],
  water: ['watering.wav', .25, 2],
  bed: ['24', .032, 1],
  dream: ['23', .055, 1],
  drawer: ['39', .065, 1],
  paper: ['19', .12, 1],
  door: ['21', .055, 1],
};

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
      const url = new URL(`../assets/dustyroom/${file}`, import.meta.url);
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

  return { syncMusic, setMusicLevel, syncEffects, unlockEffects, play };
}
