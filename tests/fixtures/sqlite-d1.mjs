import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const migrationsDirectory = new URL("../../drizzle/", import.meta.url);

class SqliteD1Statement {
  constructor(sqlite, sql) {
    this.sqlite = sqlite;
    this.sql = sql;
    this.values = [];
  }

  bind(...values) {
    this.values = values;
    return this;
  }

  async first(column) {
    const row = this.sqlite.prepare(this.sql).get(...this.values);
    if (column) return row?.[column] ?? null;
    return row ?? null;
  }

  async all() {
    return {
      success: true,
      results: this.sqlite.prepare(this.sql).all(...this.values),
      meta: {},
    };
  }

  async run() {
    const result = this.sqlite.prepare(this.sql).run(...this.values);
    return {
      success: true,
      results: [],
      meta: { changes: Number(result.changes) },
    };
  }
}

/**
 * D1's prepare/batch surface over a real SQLite database with every migration
 * applied. Use it when a test depends on what the SQL does; a hand-written fake
 * accepts a wrong condition as readily as a right one.
 */
export class SqliteD1 {
  constructor() {
    this.sqlite = new DatabaseSync(":memory:");
    this.sqlite.exec("PRAGMA foreign_keys = ON");
    for (const name of readdirSync(migrationsDirectory)
      .filter((entry) => entry.endsWith(".sql"))
      .sort()) {
      this.sqlite.exec(
        readFileSync(new URL(name, migrationsDirectory), "utf8").replaceAll(
          "--> statement-breakpoint",
          "",
        ),
      );
    }
  }

  prepare(sql) {
    return new SqliteD1Statement(this.sqlite, sql);
  }

  async batch(statements) {
    this.sqlite.exec("BEGIN IMMEDIATE");
    try {
      const results = [];
      for (const statement of statements) results.push(await statement.run());
      this.sqlite.exec("COMMIT");
      return results;
    } catch (error) {
      this.sqlite.exec("ROLLBACK");
      throw error;
    }
  }

  /** Reads rows for assertions as plain objects. */
  rows(sql, ...values) {
    return this.sqlite
      .prepare(sql)
      .all(...values)
      .map((row) => ({ ...row }));
  }

  close() {
    this.sqlite.close();
  }
}
