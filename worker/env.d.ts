// The few Cloudflare Workers types the log service uses, written out by hand so the project needs no extra package.
// Wrangler bundles the Worker itself; these exist only so `npm run typecheck` checks worker/ too.

interface SqlStorageCursor<T = Record<string, SqlStorageValue>> {
  toArray(): T[];
  readonly rowsWritten: number;
}
type SqlStorageValue = ArrayBuffer | string | number | null;
interface SqlStorage {
  exec<T = Record<string, SqlStorageValue>>(query: string, ...bindings: unknown[]): SqlStorageCursor<T>;
}
interface DurableObjectStorage {
  readonly sql: SqlStorage;
  getAlarm(): Promise<number | null>;
  setAlarm(time: number | Date): Promise<void>;
}
interface DurableObjectState {
  readonly storage: DurableObjectStorage;
}
interface DurableObjectId {}
type Rpc<T> = { [K in keyof T]: T[K] extends (...a: infer A) => infer R ? (...a: A) => Promise<Awaited<R>> : never };
type DurableObjectStub<T> = Rpc<T>;
interface DurableObjectNamespace<T> {
  idFromName(name: string): DurableObjectId;
  get(id: DurableObjectId): DurableObjectStub<T>;
}

declare module 'cloudflare:workers' {
  export abstract class DurableObject<Env = unknown> {
    protected ctx: DurableObjectState;
    protected env: Env;
    constructor(ctx: DurableObjectState, env: Env);
  }
}
