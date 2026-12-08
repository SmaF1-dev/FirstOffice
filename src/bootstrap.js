const classic = new URLSearchParams(location.search).get('version') === 'classic';
await import(classic ? './main.js' : './simple-game.js');
