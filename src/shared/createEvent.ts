import { Logger } from './Logger';

/**
 * A typed in-process event. `on` returns its own unsubscribe, so a React effect
 * can return it directly; one failing listener never stops the others.
 */
export function createEvent<T = void>(name: string) {
  const listeners = new Set<(value: T) => void>();
  return {
    on(listener: (value: T) => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    emit(value: T): void {
      // A copy: a listener may unsubscribe while being notified.
      for (const listener of [...listeners]) {
        try {
          listener(value);
        } catch (error) {
          Logger.error(`A ${name} listener failed:`, error);
        }
      }
    },
  };
}
