export function fadeThrough(cover, motion, swap, done = () => {}, duration = 360) {
  if (!motion) {
    swap();
    done();
    return;
  }
  cover.hidden = false;
  const fade = (from, to) => cover.animate([{ opacity: from }, { opacity: to }],
    { duration: duration / 2, easing: 'ease-in-out', fill: 'both' });
  const fadeIn = fade(0, 1);
  void fadeIn.finished.then(() => {
    swap();
    const fadeOut = fade(1, 0);
    fadeIn.cancel();
    return fadeOut.finished.then(() => {
      cover.hidden = true;
      fadeOut.cancel();
      done();
    });
  });
}
