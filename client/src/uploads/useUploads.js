import { useContext } from 'react';
import { UploadContext } from './UploadProvider';

export function useUploads() {
  const ctx = useContext(UploadContext);
  if (!ctx) {
    throw new Error('useUploads must be used within an UploadProvider');
  }
  return ctx;
}
