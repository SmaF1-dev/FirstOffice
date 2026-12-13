const version = new URLSearchParams(location.search).get('version');
const previous = { classic: './main.js', simple: './simple-game.js' };
if (Object.hasOwn(previous, version)) document.querySelector('#app').removeAttribute('data-studio-title');
await import(Object.hasOwn(previous, version) ? previous[version] : './studio-game.js');
