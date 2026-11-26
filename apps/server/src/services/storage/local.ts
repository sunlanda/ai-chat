import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from '../../config.js'
import { AppError } from '../../errors.js'
import type { StorageDriver } from './types.js'

/**
 * Filesystem driver: the default for one-command local runs and small
 * self-hosted installs. Keys are mapped under `DATA_DIR/files`.
 */
export function createLocalStorage(baseDir = config.storage.localDir): StorageDriver {
  const resolve = (key: string): string => {
    const target = path.resolve(baseDir, key)
    // Never allow a key to escape the storage root (`../` traversal).
    if (!target.startsWith(path.resolve(baseDir) + path.sep)) {
      throw new AppError(400, 'INVALID_STORAGE_KEY', 'Invalid storage key.')
    }
    return target
  }

  return {
    kind: 'local',
    async put(key, body) {
      const target = resolve(key)
      await fs.mkdir(path.dirname(target), { recursive: true })
      await fs.writeFile(target, body)
    },
    async get(key) {
      try {
        return await fs.readFile(resolve(key))
      } catch {
        throw new AppError(404, 'FILE_NOT_FOUND', 'The stored file no longer exists.')
      }
    },
    async delete(key) {
      await fs.rm(resolve(key), { force: true })
    },
    publicUrl(key) {
      return `/files/${key}`
    },
  }
}
