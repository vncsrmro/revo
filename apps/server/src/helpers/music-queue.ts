export type TMusicVideo = {
  id: string;
  title: string;
  author: string;
  seconds: number | null;
};
type TEntry = TMusicVideo & { addedBy: number; token: string };
export const durationSeconds = (value: string) => {
  const parts = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(value);
  if (!parts) return null;
  const seconds =
    Number(parts[1] ?? 0) * 3600 +
    Number(parts[2] ?? 0) * 60 +
    Number(parts[3] ?? 0);
  return seconds > 0 && seconds <= 86400 ? seconds : null;
};
export class MusicQueue {
  private entries: TEntry[] = [];
  private history: TEntry[] = [];
  private votes = new Set<number>();
  private started = 0;
  private sessionId: string | null = null;

  private advance(now: number) {
    const previous = this.entries.shift();
    if (previous) this.history = [previous, ...this.history].slice(0, 10);
    this.started = now;
    this.votes.clear();
  }
  private sync(now: number) {
    while (
      this.entries[0]?.seconds &&
      now >= this.started + this.entries[0].seconds * 1000
    ) {
      this.advance(this.started + this.entries[0].seconds * 1000);
    }
  }
  add(video: TMusicVideo, user: number, now: number) {
    this.sync(now);
    if (
      this.entries.length >= 40 ||
      this.entries.some((entry) => entry.id === video.id)
    )
      return false;
    if (!this.entries.length) {
      this.started = now;
      this.sessionId = crypto.randomUUID();
    }
    this.entries.push({ ...video, addedBy: user, token: crypto.randomUUID() });
    return true;
  }
  moveTo(target: MusicQueue, session: string, now: number) {
    this.sync(now);
    target.sync(now);
    if (
      !this.entries.length ||
      this.sessionId !== session ||
      target.entries.length
    )
      return false;
    target.entries = this.entries;
    target.started = this.started;
    target.sessionId = crypto.randomUUID();
    target.votes.clear();
    this.entries = [];
    this.votes.clear();
    this.sessionId = null;
    return true;
  }
  leave(user: number) {
    this.votes.delete(user);
  }
  act(
    action: 'vote' | 'remove' | 'up',
    token: string,
    user: number,
    count: number,
    now: number
  ) {
    this.sync(now);
    const index = this.entries.findIndex((entry) => entry.token === token);
    if (index < 0) return false;
    if (action === 'vote') {
      if (index !== 0) return false;
      this.votes.add(user);
      if (this.votes.size > count / 2) this.advance(now);
      return true;
    }
    if (this.entries[index]?.addedBy !== user) return false;
    if (action === 'remove') {
      if (index === 0) this.advance(now);
      else this.entries.splice(index, 1);
      return true;
    }
    if (index < 2 || this.entries[index - 1]?.addedBy !== user) return false;
    const [entry] = this.entries.splice(index, 1);
    if (entry) this.entries.splice(index - 1, 0, entry);
    return true;
  }
  snapshot(user: number, count: number, now: number) {
    this.sync(now);
    return {
      sessionId: this.entries.length ? this.sessionId : null,
      entries: [...this.entries],
      history: this.history,
      voted: this.votes.has(user),
      votes: this.votes.size,
      required: Math.floor(count / 2) + 1,
      elapsedMs: this.entries.length ? Math.max(0, now - this.started) : 0,
      offset: this.entries.length
        ? Math.max(0, Math.floor((now - this.started) / 1000))
        : 0
    };
  }
}
