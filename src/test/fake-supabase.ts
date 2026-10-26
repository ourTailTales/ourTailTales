/**
 * A stand-in for the Supabase query builder, for tests of code that talks to
 * the database through it.
 *
 * Every builder method returns the builder, so any chain type-checks at run
 * time, and each chain records its calls. Awaiting a chain, or ending it in
 * `maybeSingle()` / `single()`, takes the next queued result. Results are
 * queued in the order the code under test will ask for them.
 */
export type FakeResult = { data: unknown; error: unknown };

export function fakeSupabase(results: FakeResult[]) {
  const chains: { table: string; calls: [string, unknown[]][] }[] = [];
  const next = (): FakeResult =>
    results.shift() ?? { data: null, error: { message: "no fake result queued" } };

  const builder = (table: string) => {
    const chain = { table, calls: [] as [string, unknown[]][] };
    chains.push(chain);
    const proxy: unknown = new Proxy(
      {},
      {
        get(_target, prop: string) {
          if (prop === "then") {
            return (resolve: (value: FakeResult) => unknown, reject: (error: unknown) => unknown) =>
              Promise.resolve(next()).then(resolve, reject);
          }
          if (prop === "maybeSingle" || prop === "single") {
            return () => {
              chain.calls.push([prop, []]);
              return Promise.resolve(next());
            };
          }
          return (...args: unknown[]) => {
            chain.calls.push([prop, args]);
            return proxy;
          };
        },
      },
    );
    return proxy;
  };

  return {
    client: {
      from: (table: string) => builder(table),
      storage: { from: (bucket: string) => builder(`storage:${bucket}`) },
    },
    chains,
  };
}
