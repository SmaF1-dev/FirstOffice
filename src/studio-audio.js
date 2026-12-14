const cues = {
  click: ['32', .045, 0],
  dialogue: ['03', .055, 1],
  confirm: ['31', .08, 2],
  notice: ['41', .085, 2],
  shiftStart: ['22', .075, 2],
  shiftReport: ['02', .09, 2],
  award: ['26', .10, 3],
  release: ['26', .12, 4],
  delayed: ['47', .095, 4],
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
  let current;
  let pending;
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
      const url = new URL(`../assets/dustyroom/DM-CGS-${id}.wav`, import.meta.url);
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

  async function play(name) {
    if (!settings.clickSounds || !settings.clickVolume || !context) return;
    const [id, volume, priority] = cues[name];
    const now = performance.now();
    if (current && now < current.until && current.priority > priority) return;
    if (pending && now - pending.time < 250 && pending.priority > priority) return;
    const cue = { time: now, priority };
    pending = cue;
    const buffer = await sample(id);
    if (pending !== cue) return;
    pending = undefined;
    if (!buffer || performance.now() - now > 250 ||
        !settings.clickSounds || !settings.clickVolume || context.state !== 'running') return;

    current?.source.stop();
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    gain.gain.value = volume;
    source.connect(gain).connect(effects);
    current = { source, priority, until: performance.now() + buffer.duration * 1000 };
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      if (current?.source === source) current = undefined;
    };
    source.start();
  }

  return { syncMusic, setMusicLevel, syncEffects, unlockEffects, play };
}
