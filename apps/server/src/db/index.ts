import fs from 'node:fs'
import path from 'node:path'
import Database from 'better-sqlite3'
import { config } from '../config.js'
import { SCHEMA_SQL } from './schema.js'

let instance: Database.Database | null = null

/**
 * Lazily open the SQLite database. Tests get an in-memory database so each run
 * starts from a clean slate; everything else persists under `DATA_DIR`.
 */
export function getDb(): Database.Database {
  if (instance) return instance

  if (config.isTest) {
    instance = new Database(':memory:')
  } else {
    fs.mkdirSync(path.dirname(config.databaseFile), { recursive: true })
    instance = new Database(config.databaseFile)
    instance.pragma('journal_mode = WAL')
  }
  instance.pragma('foreign_keys = ON')
  instance.pragma('busy_timeout = 5000')
  instance.exec(SCHEMA_SQL)
  return instance
}

export function closeDb(): void {
  instance?.close()
  instance = null
}

/** Transaction helper — better-sqlite3 transactions are synchronous. */
export function transaction<T>(fn: () => T): T {
  return getDb().transaction(fn)()
}

export const jsonParse = <T>(value: string | null | undefined, fallback: T): T => {
  if (!value) return fallback
  try {
    return JSON.parse(value) as T
  } catch {
    return fallback
  }
}
