export function Party({ exit }: { code: string | null; exit(why?: string): void }) { return <button onClick={() => exit()}>x</button>; }
