type Listener = () => void;

const listeners = new Set<Listener>();

/** Notifies live queries that data changed so they re-run. Called after every write. */
export function notifyDataChanged(): void {
  for (const listener of listeners) listener();
}

export function subscribeDataChanges(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
