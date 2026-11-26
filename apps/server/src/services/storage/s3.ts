import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { config } from '../../config.js'
import { AppError } from '../../errors.js'
import { logger } from '../../utils/logger.js'
import type { StorageDriver } from './types.js'

/**
 * Any S3-compatible endpoint works: MinIO, SeaweedFS, AWS S3, Alibaba OSS
 * (S3 mode), Cloudflare R2. Path-style addressing is on by default because
 * MinIO does not support virtual-host buckets without extra DNS setup.
 */
export function createS3Storage(): StorageDriver {
  const { endpoint, region, bucket, accessKeyId, secretAccessKey, forcePathStyle } = config.storage.s3

  const client = new S3Client({
    region,
    forcePathStyle,
    ...(endpoint ? { endpoint } : {}),
    credentials: accessKeyId && secretAccessKey ? { accessKeyId, secretAccessKey } : undefined,
  })

  let bucketReady: Promise<void> | null = null

  const ensureBucket = async (): Promise<void> => {
    if (!bucketReady) {
      bucketReady = (async () => {
        try {
          await client.send(new HeadBucketCommand({ Bucket: bucket }))
        } catch {
          try {
            await client.send(new CreateBucketCommand({ Bucket: bucket }))
            logger.info(`Created object storage bucket "${bucket}"`)
          } catch (error) {
            // A concurrent worker may have created it first — verify and move on.
            await client.send(new HeadBucketCommand({ Bucket: bucket })).catch(() => {
              throw new AppError(
                502,
                'STORAGE_UNAVAILABLE',
                `Cannot access bucket "${bucket}": ${(error as Error).message}`,
              )
            })
          }
        }
      })()
    }
    return bucketReady
  }

  return {
    kind: 's3',
    async put(key, body, contentType) {
      await ensureBucket()
      await client.send(
        new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType }),
      )
    },
    async get(key) {
      await ensureBucket()
      try {
        const result = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }))
        const bytes = await result.Body?.transformToByteArray()
        if (!bytes) throw new Error('empty body')
        return Buffer.from(bytes)
      } catch {
        throw new AppError(404, 'FILE_NOT_FOUND', 'The stored file no longer exists.')
      }
    },
    async delete(key) {
      await ensureBucket()
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }))
    },
    publicUrl(key) {
      return `/files/${key}`
    },
  }
}
