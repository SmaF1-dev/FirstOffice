const version = new URLSearchParams(location.search).get('version');
const previous = { classic: './main.js', simple: './simple-game.js' };
await import(Object.hasOwn(previous, version) ? previous[version] : './studio-game.js');
