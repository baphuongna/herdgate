// A stand-in IndexedDB for the PWA harnesses (the shape of the inline one in test/web-devicekey.test.ts):
// one store keyed by `scope`, async like the real one, structured-clone on the way in and out — so a
// CryptoKey keeps its `extractable` and `usages`, as it does in a browser.
export function fakeIndexedDB(): { open: () => unknown; record: (scope: unknown) => unknown } {
  const rows = new Map<unknown, unknown>();
  const clone = <T>(v: T): T => (v === undefined ? v : structuredClone(v));
  const tx = () => {
    const t = { error: null as null | Error, oncomplete: null as null | (() => void), onerror: null, onabort: null };
    const request = (run: () => unknown) => {
      const req: { result?: unknown; onsuccess?: () => void } = {};
      queueMicrotask(() => {
        req.result = clone(run());
        req.onsuccess?.();
        t.oncomplete?.();
      });
      return req;
    };
    return Object.assign(t, {
      objectStore: () => ({
        get: (key: unknown) => request(() => rows.get(key)),
        put: (value: { scope: unknown }) => request(() => rows.set(value.scope, value)),
        clear: () => request(() => rows.clear()),
      }),
    });
  };
  const db = { createObjectStore: () => void 0, transaction: tx, close: () => void 0 };
  return {
    open: () => {
      const req: { result?: unknown; error?: unknown; onupgradeneeded?: () => void; onsuccess?: () => void } = { result: db, error: null };
      queueMicrotask(() => {
        req.onupgradeneeded?.();
        req.onsuccess?.();
      });
      return req;
    },
    record: (scope: unknown) => clone(rows.get(scope)),
  };
}
