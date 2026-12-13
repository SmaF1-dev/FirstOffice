const gap = 6;
const overlaps = (a, b) => a.left < b.right + gap && a.right > b.left - gap &&
  a.top < b.bottom + gap && a.bottom > b.top - gap;

export function studioPinLayout(app, pins, invalidate) {
  const office = app.querySelector('#office');
  const controls = [...app.querySelectorAll('#topbar, #workspace-heading, #control, #metrics, #footer, #office-caption, .studio-helper')];
  let previousKey;
  const observer = new ResizeObserver(() => {
    previousKey = undefined;
    invalidate();
  });
  for (const element of [...Object.values(pins), ...controls]) observer.observe(element);

  return (anchors, width, height) => {
    const key = [width, height, ...anchors.flatMap(({ id, x, y }) => [id, Math.round(x), Math.round(y)])].join('/');
    if (key === previousKey) return;
    previousKey = key;
    const origin = office.getBoundingClientRect();
    const relative = ({ left, top, right, bottom }) => ({
      left: left - origin.left, top: top - origin.top, right: right - origin.left, bottom: bottom - origin.top,
    });
    const blocks = controls.filter(element => app.contains(element) && element.checkVisibility({ visibilityProperty: true }))
      .flatMap(element => element.id === 'office-caption' ? [...element.children] : [element])
      .map(element => relative(element.getBoundingClientRect())).filter(box => box.right > box.left && box.bottom > box.top);
    const labels = anchors.map(anchor => {
      const pin = pins[anchor.id];
      const { width: w, height: h } = pin.getBoundingClientRect();
      return { ...anchor, pin, w, h };
    });
    const clamp = (value, limit) => Math.round(Math.max(gap, Math.min(value, limit - gap)));
    for (const { pin, w, h, x, y } of labels) {
      const preferredLeft = x - w * .13;
      const preferredTop = y - h - 9;
      let best, lowest = Infinity;
      for (const row of [0, -1, 1, -2, 2, -3, 3]) for (const column of [0, -1, 1, -2, 2]) {
        const left = clamp(preferredLeft + column * (w * .66 + gap), width - w);
        const top = clamp(preferredTop + row * (h + 2 * gap), height - h);
        const box = { left, top, right: left + w, bottom: top + h };
        const distance = Math.hypot((left - preferredLeft) * 1.15, top - preferredTop);
        const score = distance + blocks.reduce((sum, block) => sum + (overlaps(box, block) ? width + height : 0), 0);
        if (score < lowest) { best = box; lowest = score; }
      }
      blocks.push(best);
      pin.style.left = `${best.left}px`;
      pin.style.top = `${best.top}px`;
      pin.style.setProperty('--pin-tip', `${Math.round(Math.max(8, Math.min(w - 12, x - best.left)))}px`);
      pin.toggleAttribute('data-detached', Math.abs(y - best.bottom) > 24 || x < best.left - 10 || x > best.right + 10);
    }
  };
}
