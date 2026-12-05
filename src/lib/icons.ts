// Simple 24×24 stroke glyphs, one per venue. Drawn white on the venue's color.
export const ICONS: Record<string, string> = {
  tree: 'M12 2.5a5 5 0 0 0-4.8 6.4A4.5 4.5 0 0 0 8.5 17.5h7a4.5 4.5 0 0 0 1.3-8.6A5 5 0 0 0 12 2.5zM12 12v9.5',
  wave: 'M2 9c2.5-2 4.5-2 7 0s4.5 2 7 0 4.5-2 6 0M2 15c2.5-2 4.5-2 7 0s4.5 2 7 0 4.5-2 6 0',
  sailboat: 'M11 3v13H4.5zM13 6.5l5.5 9.5H13zM3 19.5c3 1.5 15 1.5 18 0',
  bolt: 'M13 2 4.5 13.5h7l-1 8.5 9-12h-7z',
  bridge: 'M2 18h20M5 18V7M19 18V7M5 8.5c3.5 5 10.5 5 14 0M9 18v-5M12 18v-4.5M15 18v-5',
  anchor: 'M12 3a2 2 0 1 0 0 4 2 2 0 1 0 0-4zM12 7v14M8.5 10.5h7M5 14a7 7 0 0 0 14 0',
  lighthouse: 'M10 3h4l1 3H9zM9 6l-2 15h10L15 6M8.2 12h7.6M5 21h14',
  ball: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18zM5.6 5.6c3 3 3 9.8 0 12.8M18.4 5.6c-3 3-3 9.8 0 12.8',
  leaf: 'M5 19C5 10 10 5 20 4c-1 10-6 15-15 15zM5 19l8-8',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  flag: 'M5 21V3M5 4h12l-2.5 4L17 12H5',
  octagon: 'M8 3h8l5 5v8l-5 5H8l-5-5V8z',
  tram: 'M3 3l18 4M12 5v3.5M6 8.5h12v9H6zM6 12.5h12M9 20.5h6',
  building: 'M5 21V4h9v17M14 9h5v12M8 7.5h3M8 11h3M8 14.5h3M3 21h18',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18zM12 7v5l3.5 2',
  crown: 'M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
  trophy: 'M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 14v4M8 21h8M9 18h6',
  pine: 'M12 2l5 7h-3l4 6h-3l3 5H6l3-5H6l4-6H7zM12 20v2',
  dome: 'M3 19a9 9 0 0 1 18 0zM12 10v9M7.5 12.5l2 6.5M16.5 12.5l-2 6.5M2 19h20',
  book: 'M4 5c3-1.5 5.5-1.5 8 0v14c-2.5-1.5-5-1.5-8 0zM12 5c2.5-1.5 5-1.5 8 0v14c-3-1.5-5.5-1.5-8 0',
  stadium: 'M3 9c0-2 4-3.5 9-3.5S21 7 21 9v7c0 2-4 3.5-9 3.5S3 18 3 16zM3 9c0 2 4 3.5 9 3.5S21 11 21 9M8 12v7M16 12v7',
  fountain: 'M12 3v9M12 6c-2.5 0-4 1.5-4 3.5M12 6c2.5 0 4 1.5 4 3.5M4 14h16l-2 6H6zM9 12h6',
  pool: 'M7 3v12M15 3v12M7 6h8M7 10h8M2 18c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0',
  droplet: 'M12 3s7 7.5 7 12a7 7 0 0 1-14 0c0-4.5 7-12 7-12z',
  apple: 'M12 7.5c-2-2-7-2-7 4 0 5 3 9.5 5 9.5 1 0 1.5-.5 2-.5s1 .5 2 .5c2 0 5-4.5 5-9.5 0-6-5-6-7-4zM12 7.5c0-2 1-4 3-4.5',
  grid: 'M4 4h16v16H4zM4 12h16M12 4v16',
}

export function glyph(name: string, size = 18, color = '#fff'): string {
  const d = ICONS[name] ?? ICONS.ball
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`
}
