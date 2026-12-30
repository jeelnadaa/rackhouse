export interface PracticeStart { id: 'sandbox' | 'fun' | 'lessons' | 'drills' | 'tricks'; shared?: unknown }
export function Practice({ exit }: { start: PracticeStart; exit(): void }) { return <button onClick={exit}>x</button>; }
