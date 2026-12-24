/** A typed event key. Each slice declares and exports its own. */
export interface EventKey<T> {
  readonly id: string;
  readonly __payload?: T;
}
export const defineEvent = <T>(id: string): EventKey<T> => ({ id });

export type Unsubscribe = () => void;

export interface EventBus {
  on<T>(key: EventKey<T>, handler: (payload: T) => void): Unsubscribe;
  emit<T>(key: EventKey<T>, payload: T): void;
}

export const createEventBus = (): EventBus => {
  const handlers = new Map<string, Set<(payload: never) => void>>();
  return {
    on: (key, handler) => {
      let set = handlers.get(key.id);
      if (!set) handlers.set(key.id, (set = new Set()));
      set.add(handler);
      return () => set.delete(handler);
    },
    emit: (key, payload) => {
      const set = handlers.get(key.id);
      if (set) for (const h of [...set]) (h as (p: typeof payload) => void)(payload);
    },
  };
};
