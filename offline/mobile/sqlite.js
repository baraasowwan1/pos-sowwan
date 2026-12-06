import { files, writeFileSync } from './files.js';
let SQL;
export function configureSqlite(value) { SQL = value; }
/** Synchronous SQLite adapter; persistence is acknowledged only after Android AtomicFile commit. */
export class DatabaseSync {
  constructor(path, options = {}) {
    this.path = path;
    this.readOnly = options.readOnly;
    this.native = new SQL.Database(files.get(path));
    this.attached = null;
  }
  exec(sql) {
    if (sql === 'DETACH DATABASE restore_source') { this.attached?.close(); this.attached = null; return; }
    this.native.run(sql);
  }
  prepare(sql) {
    return {
      all: (...args) => {
        const statement = this.native.prepare(sql);
        try { statement.bind(args); const rows = []; while (statement.step()) rows.push(statement.getAsObject()); return rows; }
        finally { statement.free(); }
      },
      get: (...args) => this.prepare(sql).all(...args)[0],
      run: (...args) => {
        if (this.readOnly) throw new Error('READ_ONLY_DATABASE');
        if (sql === 'VACUUM INTO ?') { writeFileSync(args[0], this.native.export(), { flag: 'wx' }); return {}; }
        if (sql === 'ATTACH DATABASE ? AS restore_source') { this.attached = new DatabaseSync(args[0], { readOnly: true }); return {}; }
        const copy = /^INSERT INTO (records|operations|outbox) SELECT \* FROM restore_source\.\1 WHERE store_id=\?$/.exec(sql);
        if (copy) {
          const rows = this.attached.prepare(`SELECT * FROM ${copy[1]} WHERE store_id=?`).all(args[0]);
          for (const row of rows) this.native.run(`INSERT INTO ${copy[1]} VALUES(${Object.keys(row).map(() => '?').join(',')})`, Object.values(row));
          return {};
        }
        this.native.run(sql, args);
        return { changes: this.native.getRowsModified() };
      },
    };
  }
  export() { return this.native.export(); }
  close() { this.native.close(); }
}
