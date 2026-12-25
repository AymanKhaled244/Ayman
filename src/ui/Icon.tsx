/** Ein Satz, eine Strichstärke. Ist das Symbol die einzige Information, gehört ein .vh-Text daneben. */
const PATHS = {
  check: 'M5 12.5l4.5 4.5L19 7.5',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  lock: 'M7 11V8a5 5 0 0110 0v3M5.5 11h13v9h-13z',
  clock: 'M12 7v5l3 2M12 3.5a8.5 8.5 0 100 17 8.5 8.5 0 000-17z',
  alert: 'M12 4L2.8 19.5h18.4zM12 10v4M12 16.8v.2',
  offline: 'M3 3l18 18M5 12.5a10 10 0 014-2.3M12.8 9.8A10 10 0 0119 12.5M8.5 16a5 5 0 017 0M12 19.5v.1',
  share: 'M12 15V4M8 7.5L12 4l4 3.5M6 11.5v8h12v-8',
  copy: 'M9 9h10v11H9zM5 15V4h10',
  download: 'M12 4v11M8 11.5l4 3.5 4-3.5M5 20h14',
  edit: 'M4.5 19.5l1-4L16 5l3 3L8.5 18.5zM14 7l3 3',
  trash: 'M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13',
  up: 'M6 14.5l6-6 6 6',
  down: 'M6 9.5l6 6 6-6',
  next: 'M9.5 6l6 6-6 6',
  back: 'M14.5 6l-6 6 6 6',
  calendar: 'M4.5 6.5h15v13h-15zM4.5 11h15M8.5 4v4M15.5 4v4',
  person: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4.5 20c.8-3.8 3.8-6 7.5-6s6.7 2.2 7.5 6',
  repeat: 'M5 11V9.5A2.5 2.5 0 017.5 7H18M15 4l3 3-3 3M19 13v1.5a2.5 2.5 0 01-2.5 2.5H6M9 20l-3-3 3-3',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.8v4.4M9 14.8v4.4',
  moon: 'M19 14.5A8 8 0 019.5 5a8 8 0 109.5 9.5z',
  gate: 'M5.5 20v-8.5C5.5 7.5 10 7 12 3.5c2 3.5 6.5 4 6.5 8V20z',
  list: 'M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.1M4.5 12h.1M4.5 17.5h.1',
  mail: 'M4 6h16v12H4zM4 7l8 6 8-6',
} as const

export type IconName = keyof typeof PATHS

export function Icon({ name }: { name: IconName }) {
  return <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>
}
