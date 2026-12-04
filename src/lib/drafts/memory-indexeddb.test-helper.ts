/**
 * Just enough IndexedDB, in memory, to run the local draft module on node.
 *
 * Not a general implementation: it covers what `local.ts` uses (open with an
 * upgrade, object stores keyed by a path, one index, get / getAll /
 * getAllKeys / put / delete, transactions that commit when nothing is left
 * pending and abort as a unit). What it does model faithfully is the part the
 * module depends on for not losing books: a transaction's writes land
 * together or not at all, and one that is made to fail leaves the data
 * exactly as it was.
 */

type Row = Record<string, unknown>;

type StoreData = {
  keyPath: string;
  rows: Map<string, Row>;
  indexes: Map<string, string>;
};

type Database = { version: number; stores: Map<string, StoreData> };

class FakeRequest<T> {
  result!: T;
  error: Error | null = null;
  onsuccess: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onupgradeneeded: (() => void) | null = null;
  onblocked: (() => void) | null = null;
}

class FakeTransaction {
  oncomplete: (() => void) | null = null;
  onabort: (() => void) | null = null;
  onerror: ((event: { target: FakeRequest<unknown> }) => void) | null = null;
  error: Error | null = null;
  private pending = 0;
  private finished = false;
  private readonly working: Map<string, StoreData>;

  constructor(
    private readonly database: Database,
    names: string[],
    private readonly mode: IDBTransactionMode,
    private failWith: Error | null,
    /** Values this browser will not store (see `refuseBlobs`). */
    readonly refuses: ((value: unknown) => boolean) | null = null,
  ) {
    // Writes go to a copy, which replaces the real thing only on commit.
    this.working = new Map(
      names.map((name) => {
        const store = database.stores.get(name);
        if (!store) throw new Error(`No object store ${name}`);
        return [
          name,
          { keyPath: store.keyPath, rows: new Map(store.rows), indexes: store.indexes },
        ];
      }),
    );
    this.scheduleCommit();
  }

  objectStore(name: string): FakeObjectStore {
    const store = this.working.get(name);
    if (!store) throw new Error(`Store ${name} is not in this transaction`);
    return new FakeObjectStore(this, store);
  }

  request<T>(work: () => T): FakeRequest<T> {
    if (this.finished) throw new Error("TransactionInactiveError");
    const request = new FakeRequest<T>();
    this.pending += 1;
    setTimeout(() => {
      this.pending -= 1;
      try {
        request.result = work();
        request.onsuccess?.();
      } catch (error) {
        // As a browser does: the request hears of it, the error passes up to
        // the transaction, and the transaction aborts — nothing it wrote lands.
        request.error = error as Error;
        request.onerror?.();
        this.onerror?.({ target: request as FakeRequest<unknown> });
        this.failWith ??= error as Error;
      }
      this.scheduleCommit();
    }, 0);
    return request;
  }

  write(): void {
    if (this.mode !== "readwrite") throw new Error("ReadOnlyError");
  }

  private scheduleCommit(): void {
    setTimeout(() => {
      if (this.finished || this.pending > 0) return;
      this.finished = true;
      if (this.failWith) {
        this.error = this.failWith;
        this.onabort?.();
        return;
      }
      if (this.mode === "readwrite") {
        for (const [name, store] of this.working) {
          this.database.stores.get(name)!.rows = store.rows;
        }
      }
      this.oncomplete?.();
    }, 0);
  }
}

class FakeObjectStore {
  constructor(
    private readonly transaction: FakeTransaction,
    private readonly store: StoreData,
  ) {}

  get(key: string): FakeRequest<Row | undefined> {
    return this.transaction.request(() => this.store.rows.get(key));
  }

  getAll(): FakeRequest<Row[]> {
    return this.transaction.request(() => [...this.store.rows.values()]);
  }

  put(value: Row): FakeRequest<string> {
    this.transaction.write();
    const key = String(value[this.store.keyPath]);
    return this.transaction.request(() => {
      if (this.transaction.refuses?.(value)) {
        throw Object.assign(
          new Error("Error preparing Blob/File data to be stored in object store"),
          { name: "UnknownError" },
        );
      }
      this.store.rows.set(key, { ...value });
      return key;
    });
  }

  delete(key: string): FakeRequest<undefined> {
    this.transaction.write();
    return this.transaction.request(() => {
      this.store.rows.delete(key);
      return undefined;
    });
  }

  index(name: string): {
    getAll: (value: string) => FakeRequest<Row[]>;
    getAllKeys: (value: string) => FakeRequest<string[]>;
  } {
    const path = this.store.indexes.get(name);
    if (!path) throw new Error(`No index ${name}`);
    const matching = (value: string): [string, Row][] =>
      [...this.store.rows.entries()].filter(([, row]) => row[path] === value);
    return {
      getAll: (value) => this.transaction.request(() => matching(value).map(([, row]) => row)),
      getAllKeys: (value) =>
        this.transaction.request(() => matching(value).map(([key]) => key)),
    };
  }

  createIndex(name: string, keyPath: string): void {
    this.store.indexes.set(name, keyPath);
  }
}

export type MemoryIndexedDb = {
  factory: IDBFactory;
  /** Every row of a store, as it is committed right now. */
  rows: (store: string) => Row[];
  /** Puts a row straight into a store, as an older version of the app would have. */
  seed: (store: string, row: Row) => void;
  /** Makes the next `count` read-write transactions abort, as a full disk does. */
  failNextWrites: (count: number) => void;
  /**
   * From now on, refuses any value holding a Blob or File, as Safari does in
   * a Private Browsing tab (WebKit bug 268037).
   */
  refuseBlobs: () => void;
};

/** Whether a value holds a Blob anywhere inside it. */
function holdsBlob(value: unknown, depth = 0): boolean {
  if (value instanceof Blob) return true;
  if (depth > 4 || !value || typeof value !== "object") return false;
  if (Object.prototype.toString.call(value) === "[object ArrayBuffer]") return false;
  const children = Array.isArray(value) ? value : Object.values(value);
  return children.some((child) => holdsBlob(child, depth + 1));
}

export function memoryIndexedDb(): MemoryIndexedDb {
  const databases = new Map<string, Database>();
  let failures = 0;
  let refusing = false;

  const connection = (database: Database) => ({
    get objectStoreNames() {
      return { contains: (name: string) => database.stores.has(name) };
    },
    createObjectStore(name: string, options: { keyPath: string }) {
      const store: StoreData = { keyPath: options.keyPath, rows: new Map(), indexes: new Map() };
      database.stores.set(name, store);
      return {
        createIndex: (indexName: string, keyPath: string) => {
          store.indexes.set(indexName, keyPath);
        },
      };
    },
    transaction(names: string | string[], mode: IDBTransactionMode = "readonly") {
      const list = Array.isArray(names) ? names : [names];
      let failWith: Error | null = null;
      if (mode === "readwrite" && failures > 0) {
        failures -= 1;
        failWith = new Error("QuotaExceededError");
      }
      return new FakeTransaction(database, list, mode, failWith, refusing ? holdsBlob : null);
    },
    close() {},
  });

  const factory = {
    open(name: string, version: number) {
      const request = new FakeRequest<unknown>();
      setTimeout(() => {
        let database = databases.get(name);
        const upgrading = !database || database.version < version;
        database ??= { version: 0, stores: new Map() };
        databases.set(name, database);
        request.result = connection(database);
        if (upgrading) {
          database.version = version;
          request.onupgradeneeded?.();
        }
        request.onsuccess?.();
      }, 0);
      return request;
    },
  } as unknown as IDBFactory;

  return {
    factory,
    rows: (store) => {
      const database = [...databases.values()][0];
      return database ? [...(database.stores.get(store)?.rows.values() ?? [])] : [];
    },
    seed: (store, row) => {
      const database = [...databases.values()][0];
      const target = database?.stores.get(store);
      if (!target) throw new Error("Open the database before seeding it.");
      target.rows.set(String(row[target.keyPath]), row);
    },
    failNextWrites: (count) => {
      failures = count;
    },
    refuseBlobs: () => {
      refusing = true;
    },
  };
}

/**
 * Web Locks shared between every copy of a module loaded in this process, so
 * two copies of `local.ts` behave like two tabs of one browser.
 */
export function memoryLocks(): LockManager {
  const held = new Set<string>();
  return {
    request: (async (
      name: string,
      options: { ifAvailable?: boolean },
      callback: (lock: { name: string } | null) => Promise<void> | undefined,
    ) => {
      if (held.has(name)) {
        if (options.ifAvailable) return callback(null);
        throw new Error("This fake only supports ifAvailable.");
      }
      held.add(name);
      try {
        return await callback({ name });
      } finally {
        held.delete(name);
      }
    }) as unknown as LockManager["request"],
    query: async () => ({ held: [], pending: [] }),
  } as LockManager;
}
