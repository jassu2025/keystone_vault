import mongoose from 'mongoose';
import { Readable } from 'stream';

function getBucket() {
  const db = mongoose.connection.db;
  if (!db) {
    throw new Error('MongoDB connection is not ready');
  }
  return new mongoose.mongo.GridFSBucket(db, { bucketName: 'vault_files' });
}

export function uploadBufferToGridFS(buffer, filename, contentType) {
  return new Promise((resolve, reject) => {
    const bucket = getBucket();
    const uploadStream = bucket.openUploadStream(filename, { contentType });
    const readable = Readable.from(buffer);

    readable
      .pipe(uploadStream)
      .on('error', reject)
      .on('finish', () => resolve(uploadStream.id));
  });
}

export function openGridFSDownloadStream(gridFsId) {
  const bucket = getBucket();
  return bucket.openDownloadStream(gridFsId);
}

export async function deleteFromGridFS(gridFsId) {
  const bucket = getBucket();
  try {
    await bucket.delete(gridFsId);
  } catch (err) {
    if (err?.message?.includes('FileNotFound')) {
      return;
    }
    throw err;
  }
}
