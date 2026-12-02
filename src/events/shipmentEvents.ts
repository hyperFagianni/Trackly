/**
 * Minimal in-process pub/sub so screens can refresh when shipment data
 * changes outside their own handlers — e.g. the first tracking fetch that
 * add.tsx kicks off *after* navigating back to the home screen, or a sync
 * finishing while the list is visible.
 */
type Listener = () => void;

const listeners = new Set<Listener>();

export function onShipmentsChanged(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function emitShipmentsChanged(): void {
  listeners.forEach((listener) => {
    try {
      listener();
    } catch (error) {
      console.warn('Listener shipmentsChanged fallito:', error);
    }
  });
}
