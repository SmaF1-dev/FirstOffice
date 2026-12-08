export function portrait(director) {
  return `<span aria-hidden="true" class="portrait ${director.id}" style="--skin:${director.skin};--hair:${director.hair};--shirt:${director.shirt}">
    <i class="portrait-shadow"></i><i class="portrait-body"></i><i class="portrait-neck"></i><i class="portrait-head"></i><i class="portrait-hair"></i><i class="portrait-face"></i>
  </span>`;
}
