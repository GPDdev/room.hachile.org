const paths = {
  search:'<circle cx="10.7" cy="10.7" r="7.3"/><path d="m16 16 5 5"/>',
  compass:'<circle cx="12" cy="12" r="9.25"/><path d="m16 8-2.7 5.3L8 16l2.7-5.3z"/>',
  bookmark:'<path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.5L5 21V4a1 1 0 0 1 1-1Z"/>',
  star:'<path d="m12 2.5 2.95 6.1 6.72.94-4.86 4.7 1.19 6.67-6-3.2-6 3.2 1.19-6.68-4.86-4.7L9 8.6Z"/>',
  chat:'<path d="M7 19.5 3 21l1-5a9 9 0 1 1 3 3.5Z"/><path d="M8 10h8m-8 4h5"/>',
  globe:'<circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4" ry="9.5"/><path d="M2.5 12h19"/>',
  help:'<circle cx="12" cy="12" r="9.5"/><path d="M9 9a3 3 0 1 1 4.8 2.4c-1.2.8-1.8 1.3-1.8 2.4m0 3.2h.01"/>',
  down:'<path d="m6 9 6 6 6-6"/>',
  right:'<path d="m9 6 6 6-6 6"/>',
  pin:'<path d="M20 10c0 5.8-8 12-8 12S4 15.8 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.7"/>',
  building:'<path d="M3 21h18M5 21V4a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v17m0-12h4v12M9 7h.1M12 7h.1M9 11h.1m2.9 0h.1M9 15h.1m2.9 0h.1"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M7 3v4m10-4v4M3 10h18M8 14h.1M12 14h.1M16 14h.1M8 17h.1M12 17h.1"/>',
  clock:'<circle cx="12" cy="12" r="9.4"/><path d="M12 6.5V12l3.6 2.1"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  list:'<path d="M3 5h1m4 0h13M3 12h1m4 0h13M3 19h1m4 0h13"/>',
  check:'<path d="m4 12 5 5 11-11"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  refresh:'<path d="M20 6v5h-5M4 18v-5h5M20 11a8 8 0 0 0-14.7-4M4 13a8 8 0 0 0 14.7 4"/>',
  info:'<circle cx="12" cy="12" r="9.5"/><path d="M12 16v-5m0-4v.2"/>',
  report:'<path d="M5 22V4c5.2-4 8.8 4 15 0v10c-6.2 4-9.8-4-15 0"/>',
  external:'<path d="M14 3h7v7M21 3 10 14m8 0v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5"/>',
  library:'<path d="M2 9 12 3l10 6H2Zm1 12h18M6 12v6m6-6v6m6-6v6"/>'
};

export function icon(name) {
  return '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + paths[name] + '</svg>';
}
