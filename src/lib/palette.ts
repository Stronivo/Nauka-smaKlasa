/** Muted, print-like colours – used for subjects and profiles. */
export const COLORS: Record<string, { name: string; hex: string; soft: string; softDark: string }> = {
  vermilion: { name: 'Cynober', hex: '#d9531e', soft: '#f8e3d6', softDark: '#3a2418' },
  ochre: { name: 'Ochra', hex: '#c08a1e', soft: '#f5ead0', softDark: '#3a2f16' },
  olive: { name: 'Oliwka', hex: '#6f8a2c', soft: '#e7ecd6', softDark: '#283018' },
  forest: { name: 'Las', hex: '#2f7d5b', soft: '#d9ece2', softDark: '#18302a' },
  teal: { name: 'Morski', hex: '#1f7c86', soft: '#d6eaec', softDark: '#152f33' },
  cobalt: { name: 'Kobalt', hex: '#2f5fb3', soft: '#dce5f5', softDark: '#18243d' },
  indigo: { name: 'Indygo', hex: '#5a4fb0', soft: '#e3e0f4', softDark: '#24213d' },
  plum: { name: 'Śliwka', hex: '#8f3f8a', soft: '#f0dfee', softDark: '#33203a' },
  rose: { name: 'Róż', hex: '#c23b5c', soft: '#f6dce2', softDark: '#3a1c25' },
  graphite: { name: 'Grafit', hex: '#55524b', soft: '#e7e3da', softDark: '#2b2925' },
}
export const COLOR_KEYS = Object.keys(COLORS)
export const colorOf = (key: string | undefined) => COLORS[key ?? ''] ?? COLORS.graphite

/** Icons available for subjects (lucide names). */
export const SUBJECT_ICONS = [
  'Calculator', 'BookOpenText', 'Languages', 'Landmark', 'Globe', 'Leaf', 'FlaskConical', 'Atom',
  'Monitor', 'Music', 'Palette', 'Dumbbell', 'Sigma', 'Ruler', 'Microscope', 'Dna', 'Feather',
  'Map', 'Mountain', 'Scale', 'Brain', 'Lightbulb', 'PenTool', 'Code', 'Church', 'Drama',
  'Telescope', 'Magnet', 'BookMarked', 'MessagesSquare',
]

/** Profile avatars – drawn glyphs, no emoji. */
export const AVATARS = [
  'initials', 'Cat', 'Bird', 'Squirrel', 'Rabbit', 'Turtle', 'Fish', 'Zap', 'Rocket', 'Orbit', 'Mountain', 'Waves', 'Sun', 'Moon', 'Star', 'Compass', 'Ghost', 'Gamepad2',
] as const

export const SUBJECT_SUGGESTIONS: { name: string; icon: string; color: string }[] = [
  { name: 'Matematyka', icon: 'Calculator', color: 'cobalt' },
  { name: 'Język polski', icon: 'BookOpenText', color: 'vermilion' },
  { name: 'Język angielski', icon: 'Languages', color: 'indigo' },
  { name: 'Historia', icon: 'Landmark', color: 'ochre' },
  { name: 'Geografia', icon: 'Globe', color: 'teal' },
  { name: 'Biologia', icon: 'Leaf', color: 'forest' },
  { name: 'Chemia', icon: 'FlaskConical', color: 'plum' },
  { name: 'Fizyka', icon: 'Atom', color: 'olive' },
  { name: 'Informatyka', icon: 'Monitor', color: 'graphite' },
  { name: 'Język hiszpański', icon: 'MessagesSquare', color: 'rose' },
]
