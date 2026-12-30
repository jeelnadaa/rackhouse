export type RoomId = 'rackhouse' | 'cornerbar' | 'basement' | 'arena' | 'rooftop' | 'snookerclub';
export interface Look { name: string; mood: string; wood: 'oak' | 'dark' | 'red'; woodTint: number; cloth: number; trim: number; lamp: 'copper' | 'green' | 'white' | 'none' | 'globe'; light: number; lightPower: number; lampY: number; env: number }
export const ROOMS: Record<RoomId, Look> = {
  rackhouse: { name: 'The Rackhouse', mood: 'Barrels, copper and warm lamps', wood: 'dark', woodTint: 0xffffff, cloth: 0x0b5fae, trim: 0xc9784a, lamp: 'copper', light: 0xffe0bf, lightPower: 1, lampY: 0.98, env: 1 },
  cornerbar: { name: 'Corner Bar', mood: 'Neon, jukebox, worn table', wood: 'red', woodTint: 0xcfa890, cloth: 0x0e7a52, trim: 0xb8b2a8, lamp: 'green', light: 0xffd8ac, lightPower: 0.95, lampY: 0.95, env: 1.1 },
  basement: { name: 'Basement', mood: 'Home table, string lights, sofa', wood: 'oak', woodTint: 0xffffff, cloth: 0x8c2f2c, trim: 0xc8a45a, lamp: 'white', light: 0xffe2c0, lightPower: 0.9, lampY: 0.9, env: 1 },
  arena: { name: 'Arena', mood: 'Spotlights and a quiet crowd', wood: 'dark', woodTint: 0x6a6a72, cloth: 0x0f78b4, trim: 0xd8dade, lamp: 'none', light: 0xf4f6ff, lightPower: 1.25, lampY: 1.7, env: 1.2 },
  rooftop: { name: 'Rooftop', mood: 'Open air above the city', wood: 'oak', woodTint: 0xd8c0a8, cloth: 0x3c5a78, trim: 0xc79a4b, lamp: 'globe', light: 0xffe6c6, lightPower: 0.95, lampY: 1.0, env: 1 },
  snookerclub: { name: 'Snooker Club', mood: 'Wood panels, green shades', wood: 'red', woodTint: 0xffffff, cloth: 0x146b3a, trim: 0xc79a4b, lamp: 'green', light: 0xfff0d8, lightPower: 1.05, lampY: 1.02, env: 1 },
};
export type Quality = 'low' | 'medium' | 'high';
