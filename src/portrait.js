import { heroOptions } from './studio-hero.js';

export function portrait(director) {
  const hairstyle = Object.hasOwn(heroOptions.hairstyle, director.hairstyle) ? director.hairstyle : '';
  return `<span aria-hidden="true" class="portrait ${director.id}"${hairstyle ? ` data-hairstyle="${hairstyle}"` : ''} style="--skin:${director.skin};--hair:${director.hair};--shirt:${director.shirt}">
    <i class="portrait-shadow"></i><i class="portrait-body"></i><i class="portrait-neck"></i><i class="portrait-head"></i><i class="portrait-hair"></i><i class="portrait-face"></i>
  </span>`;
}
