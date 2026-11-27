export interface History<T> {
  before: T[];
  after: T[];
}

export function record<T>(history: History<T>, current: T): History<T> {
  return { before: [...history.before.slice(-59), current], after: [] };
}

export function step<T>(history: History<T>, current: T, direction: 'undo' | 'redo'): { state: T; history: History<T> } | undefined {
  if (direction === 'undo') {
    const state = history.before.at(-1);
    if (state === undefined) return;
    return { state, history: { before: history.before.slice(0, -1), after: [current, ...history.after] } };
  }
  const [state, ...after] = history.after;
  if (state === undefined) return;
  return { state, history: { before: [...history.before, current], after } };
}
