process.env.DATABASE_URL ??= 'postgresql://postgres:postgres@localhost:5432/test_db'
process.env.VITE_SUPABASE_URL ??= 'https://example.supabase.co'
process.env.VITE_SUPABASE_ANON_KEY ??= 'test-anon-key'
process.env.SUPABASE_SERVICE_ROLE_KEY ??= 'test-service-role-key'

// Node >= 22 declares a built-in `localStorage` global that stays `undefined`
// unless the process is started with `--localstorage-file`. It is defined before
// jsdom populates the test globals, so jsdom's own Storage never lands and
// `window.localStorage` reads back as undefined. Install an in-memory Storage
// when that happens.
class MemoryStorage implements Storage {
  #entries = new Map<string, string>()

  get length() {
    return this.#entries.size
  }

  key(index: number) {
    return Array.from(this.#entries.keys())[index] ?? null
  }

  getItem(key: string) {
    return this.#entries.get(String(key)) ?? null
  }

  setItem(key: string, value: string) {
    this.#entries.set(String(key), String(value))
  }

  removeItem(key: string) {
    this.#entries.delete(String(key))
  }

  clear() {
    this.#entries.clear()
  }

  [name: string]: unknown
}

for (const storageKey of ['localStorage', 'sessionStorage'] as const) {
  if (!window[storageKey]) {
    Object.defineProperty(window, storageKey, {
      configurable: true,
      writable: true,
      value: new MemoryStorage(),
    })
  }
}

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  }),
})

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}

Object.defineProperty(window, 'ResizeObserver', {
  writable: true,
  value: ResizeObserverMock,
})

Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
  writable: true,
  value: () => undefined,
})
