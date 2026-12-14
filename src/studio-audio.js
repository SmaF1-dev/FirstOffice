export function makeStudioAudio(settings) {
  const music = new Audio();
  music.preload = 'none';
  music.loop = true;
  music.src = new URL('../assets/zephiramusic-lo-fi-opener-598428.mp3', import.meta.url).href;
  let context;

  function syncMusic() {
    music.volume = .28 * (settings.musicVolume / 100);
    if (!settings.music) music.pause();
    else if (music.paused) music.play().catch(() => {});
  }

  function playClick() {
    if (!settings.clickSounds || !settings.clickVolume || !window.AudioContext) return;
    try { context ??= new window.AudioContext(); } catch { return; }
    if (context.state !== 'running') context.resume().catch(() => {});

    const time = context.currentTime;
    const tone = context.createOscillator();
    const level = context.createGain();
    tone.type = 'triangle';
    tone.frequency.setValueAtTime(420, time);
    tone.frequency.exponentialRampToValueAtTime(260, time + .035);
    level.gain.setValueAtTime(.0001, time);
    level.gain.exponentialRampToValueAtTime(.0616 * (settings.clickVolume / 50), time + .004);
    level.gain.exponentialRampToValueAtTime(.0001, time + .065);
    tone.connect(level).connect(context.destination);
    tone.start(time);
    tone.stop(time + .07);
  }

  return { syncMusic, playClick, pauseMusic: () => music.pause() };
}
