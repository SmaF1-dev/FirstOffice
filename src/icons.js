const paths = {
  window: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M12 4v16M4 13h16"/>',
  plant: '<path d="M12 15v-4m0 1C6 12 4 9 5 5c5 0 8 2 7 7Zm0-2c0-4 3-6 7-6 0 4-2 7-7 7Zm-5 5h10l-1 6H8z"/>',
  office: '<path d="M3 21h18M5 21V9l9-5v17m0-12 5 3v9M8 11v1m3-3v1m-3 5v1m3-3v1m6 1v1"/>',
  home: '<path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 21v-7h6v7"/>',
  board: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 17v4m-4 0h8M7 12l3-3 3 2 4-4"/>',
  history: '<path d="M3 10a9 9 0 1 1 3 8M3 4v6h6m3-3v5l3 2"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  diagonal: '<path d="M6 18 18 6M8 6h10v10"/>',
  cash: '<path d="M20 8V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-2m-5-8h6v8h-6a4 4 0 0 1 0-8Zm1 4h.01"/>',
  team: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-4m-3-12a4 4 0 0 1 0 8"/><circle cx="9" cy="7" r="4"/>',
  chart: '<path d="M3 3v18h18M7 16l4-5 4 2 5-7m-5 0h5v5"/>',
  game: '<path d="M7 6h10a4 4 0 0 1 4 3l1 6a3 3 0 0 1-5 3l-2-2H9l-2 2a3 3 0 0 1-5-3l1-6a4 4 0 0 1 4-3Zm1 3v5m-2.5-2.5h5m5.5-1.5h.01m3 3h.01"/>',
  social: '<path d="M21 11a7 7 0 0 1-7 7H8l-5 3v-6a7 7 0 0 1-1-4 7 7 0 0 1 7-7h5a7 7 0 0 1 7 7Zm-14 0h.01m4 0h.01m4 0h.01"/>',
  lab: '<path d="M9 3h6m-5 0v7l-6 8a2 2 0 0 0 2 3h12a2 2 0 0 0 2-3l-6-8V3M7 15h10m-7 3h.01"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  play: '<path d="m8 5 12 7-12 7z"/>',
  music: '<path d="M9 18V5l12-2v13M9 9l12-2"/><ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="18" cy="16" rx="3" ry="2"/>',
  speaker: '<path d="M3 9h4l5-4v14l-5-4H3zm12 0a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/>',
  settings: '<path d="M10 3h4l.6 2.4 1.7 1 2.4-.7 2 3.5-1.8 1.7v2.2l1.8 1.7-2 3.5-2.4-.7-1.7 1L14 21h-4l-.6-2.4-1.7-1-2.4.7-2-3.5 1.8-1.7v-2.2L3.3 9.2l2-3.5 2.4.7 1.7-1z"/><circle cx="12" cy="12" r="3"/>',
  reset: '<path d="M3 10a9 9 0 1 1 3 8M3 4v6h6"/>',
  flag: '<path d="M5 21V4m0 1c5-5 9 5 15 0v10c-6 5-10-5-15 0"/>',
  globe: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  book: '<path d="M12 6a6 6 0 0 0-5-2H3v15h4c3 0 5 2 5 2s2-2 5-2h4V4h-4a6 6 0 0 0-5 2v15"/>',
};

export function icon(name, size = 20) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] ?? ''}</svg>`;
}
