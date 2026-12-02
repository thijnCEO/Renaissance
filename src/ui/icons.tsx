// Small line-icon set (SF Symbols-like weight), drawn inline so the app works offline.

const paths: Record<string, string> = {
  box: 'M12 2.5 20.5 7v10L12 21.5 3.5 17V7L12 2.5Zm0 0v0M3.5 7 12 11.5 20.5 7M12 11.5v10',
  cylinder: 'M5 6c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3Zm0 0v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6',
  cone: 'M12 3 5 18c0 1.7 3.1 3 7 3s7-1.3 7-3L12 3Zm-7 15c0-1.7 3.1-3 7-3s7 1.3 7 3',
  sphere: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-9 9c0 1.9 4 3.5 9 3.5s9-1.6 9-3.5',
  torus: 'M12 7c5 0 9 2.2 9 5s-4 5-9 5-9-2.2-9-5 4-5 9-5Zm0 3.2c-2.6 0-4.5.8-4.5 1.8s1.9 1.8 4.5 1.8 4.5-.8 4.5-1.8-1.9-1.8-4.5-1.8Z',
  capsule: 'M8 3h8a4 4 0 0 1 4 4v0M8 3a4 4 0 0 0-4 4v10a4 4 0 0 0 4 4h8a4 4 0 0 0 4-4V7M4 12h16',
  column: 'M7 3h10l3 3v12l-3 3H7l-3-3V6l3-3Zm0 0v18M17 3v18',
  sun: 'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7ZM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1',
  moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z',
  reset: 'M4 12a8 8 0 1 0 2.3-5.7M4 4v5h5',
  grid: 'M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18',
  magnet: 'M6 3v9a6 6 0 0 0 12 0V3h-4v9a2 2 0 0 1-4 0V3H6ZM6 7h4M14 7h4',
  ungroup: 'M3 6.5A1.5 1.5 0 0 1 4.5 5h4l2 2h9A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-11ZM9 13h6',
  learn: 'M12 6c-2-1.5-5-2-8-1.5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5v-13c-3-.5-6 0-8 1.5Zm0 0v13',
  play: 'M7 4.5v15l12-7.5-12-7.5Z',
  pause: 'M8 5v14M16 5v14',
  step: 'M6 5v14l9-7-9-7ZM18 5v14',
  hinge: 'M12 3v18M7 6h5M7 18h5M12 12l6-6M15 6h3v3',
  keyboard: 'M3 6h18v12H3zM7 10h.01M11 10h.01M15 10h.01M7 14h10',
  profile: 'M2.5 13.5c3-4.5 8-6 13-5.5 3 .3 5.2 1.6 6 3.2-1.8 1.8-7 3-12 2.9-3 0-5.5-.3-7-.6Z',
  folder: 'M3 6.5A1.5 1.5 0 0 1 4.5 5h4l2 2h9A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-11Z',
  eye: 'M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Zm10-3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  eyeOff: 'M3 3l18 18M10.6 6.1A10 10 0 0 1 12 6c6.4 0 10 6 10 6a17 17 0 0 1-3 3.6M6.6 6.7A16.5 16.5 0 0 0 2 12s3.6 6.5 10 6.5c1.8 0 3.3-.5 4.6-1.2M9.9 9.9a3 3 0 0 0 4.2 4.2',
  chevronRight: 'M9 5l7 7-7 7',
  chevronDown: 'M5 9l7 7 7-7',
  undo: 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
  redo: 'M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13',
  move: 'M12 2v20M2 12h20M12 2l-3 3m3-3 3 3M12 22l-3-3m3 3 3-3M2 12l3-3m-3 3 3 3M22 12l-3-3m3 3-3 3',
  rotate: 'M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5',
  explode: 'M12 12m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8',
  section: 'M4 4h16v16H4zM4 20 20 4',
  com: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 3v18M3 12h18',
  clash: 'M9 4a6 6 0 1 0 0 12A6 6 0 0 0 9 4Zm6 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12Z',
  export: 'M12 15V3m0 0L7.5 7.5M12 3l4.5 4.5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6',
  open: 'M3 7.5A1.5 1.5 0 0 1 4.5 6h4l2 2h9A1.5 1.5 0 0 1 21 9.5V11M3 7.5V18l3-7h16l-3 8H4.5',
  save: 'M5 3h11l4 4v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 1-2Zm2 0v5h8V3M7 21v-7h10v7',
  sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Zm6.5 11 .8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  duplicate: 'M8 8h12v12H8zM4 16V4h12',
  group: 'M3 6.5A1.5 1.5 0 0 1 4.5 5h4l2 2h9A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-11ZM12 10v6M9 13h6',
  wireframe: 'M12 2.5 20.5 7v10L12 21.5 3.5 17V7L12 2.5ZM3.5 7l17 10M20.5 7l-17 10M12 2.5v19',
  image: 'M4 5h16v14H4zM4 15l4.5-4.5L13 15m-2-2 2.5-2.5L20 17M15.5 8.5h.01',
  send: 'M4 12 20 4l-6 16-2.5-6.5L4 12Z',
  panelLeft: 'M3 4.5h18v15H3zM9 4.5v15',
  panelRight: 'M3 4.5h18v15H3zM15 4.5v15',
  foldAll: 'M7 4l5 5 5-5M7 20l5-5 5 5',
  openAll: 'M7 9l5-5 5 5M7 15l5 5 5-5',
  minimise: 'M5 18h14',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6 6 18',
  key: 'M14.5 9.5a4 4 0 1 1-1.2-2.8M14.5 9.5 21 16v3h-3v-2h-2v-2h-2l-1.2-1.2',
};

export function Icon({ name, size = 16, className }: { name: string; size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={((size >= 18 ? 1.5 : 1.25) * 24) / size} strokeLinecap="butt" strokeLinejoin="miter" aria-hidden>
      <path d={paths[name] ?? paths.box} />
    </svg>
  );
}
