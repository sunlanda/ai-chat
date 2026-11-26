import { config } from '../../config.js'
import { createLocalStorage } from './local.js'
import { createS3Storage } from './s3.js'
import type { StorageDriver } from './types.js'

let driver: StorageDriver | null = null

export function getStorage(): StorageDriver {
  if (!driver) {
    driver = config.storage.driver === 's3' ? createS3Storage() : createLocalStorage()
  }
  return driver
}

/** Test hook — lets specs inject an in-memory driver. */
export function setStorage(next: StorageDriver | null): void {
  driver = next
}

export type { StorageDriver }
