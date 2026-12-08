// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { UploadProvider, parseUploadResponse } from './UploadProvider';
import { useUploads } from './useUploads';
import { api } from '../api';

vi.mock('../api', () => ({
  api: {
    post: vi.fn(),
  },
}));

function makeFile(name = 'test.txt') {
  return new File(['hello'], name, { type: 'text/plain' });
}

describe('UploadProvider share-after-upload', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('g. parseUploadResponse handles all shapes and throws on missing id', () => {
    expect(parseUploadResponse({ document: { id: 'doc1' } })).toBe('doc1');
    expect(parseUploadResponse({ document: { _id: 'doc2' } })).toBe('doc2');
    expect(parseUploadResponse({ _id: 'doc3' })).toBe('doc3');
    expect(parseUploadResponse({ id: 'doc4' })).toBe('doc4');
    expect(() => parseUploadResponse({})).toThrow(/document id/i);
  });

  it('a. plan set BEFORE upload finishes -> share fires once after upload succeeds', async () => {
    let resolveUpload;
    api.post.mockImplementation((url) => {
      if (url === '/documents') {
        return new Promise((res) => {
          resolveUpload = () => res({ data: { document: { id: 'd1' } } });
        });
      }
      return Promise.resolve({ data: {} });
    });

    const { result } = renderHook(() => useUploads(), { wrapper: UploadProvider });

    let batchId;
    act(() => {
      batchId = result.current.addFiles([{ file: makeFile(), title: 'Doc 1' }]);
      result.current.setSharePlan(batchId, [{ email: 'bob@test.com', permission: 'view' }]);
    });

    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));
    await act(async () => resolveUpload());

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith('/documents/d1/share', {
        email: 'bob@test.com',
        permission: 'view',
      })
    );
    expect(api.post).toHaveBeenCalledTimes(2);
  });

  it('b. plan set AFTER upload finished -> share fires immediately, once', async () => {
    api.post.mockImplementation((url) => {
      if (url === '/documents') return Promise.resolve({ data: { document: { id: 'd2' } } });
      return Promise.resolve({ data: {} });
    });

    const { result } = renderHook(() => useUploads(), { wrapper: UploadProvider });

    let batchId;
    act(() => {
      batchId = result.current.addFiles([{ file: makeFile(), title: 'Doc 2' }]);
    });

    await waitFor(() => expect(result.current.jobs[0]?.status).toBe('done-uploading'));

    act(() => {
      result.current.setSharePlan(batchId, [{ email: 'bob@test.com', permission: 'download' }]);
    });

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith('/documents/d2/share', {
        email: 'bob@test.com',
        permission: 'download',
      })
    );
    expect(api.post).toHaveBeenCalledTimes(2);
  });

  it('c & f. two files x two recipients -> 4 share requests, no duplicates on repeat setSharePlan', async () => {
    let docSeq = 0;
    api.post.mockImplementation((url) => {
      if (url === '/documents') {
        docSeq += 1;
        return Promise.resolve({ data: { document: { id: `doc-${docSeq}` } } });
      }
      return Promise.resolve({ data: {} });
    });

    const { result } = renderHook(() => useUploads(), { wrapper: UploadProvider });

    let batchId;
    act(() => {
      batchId = result.current.addFiles([
        { file: makeFile('a.txt'), title: 'A' },
        { file: makeFile('b.txt'), title: 'B' },
      ]);
      const plan = [
        { email: 'bob@test.com', permission: 'view' },
        { email: 'carol@test.com', permission: 'download' },
      ];
      result.current.setSharePlan(batchId, plan);
      result.current.setSharePlan(batchId, plan);
    });

    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(6)); // 2 uploads + 4 shares
  });

  it('d. upload fails -> no share request for that file', async () => {
    api.post.mockRejectedValueOnce(new Error('Network error'));

    const { result } = renderHook(() => useUploads(), { wrapper: UploadProvider });

    let batchId;
    act(() => {
      batchId = result.current.addFiles([{ file: makeFile(), title: 'Fail' }]);
      result.current.setSharePlan(batchId, [{ email: 'bob@test.com', permission: 'view' }]);
    });

    await waitFor(() => expect(result.current.jobs[0]?.status).toBe('failed'));
    expect(api.post).toHaveBeenCalledTimes(1);
  });

  it('e. share returns 404 -> neutral failure row, other shares continue; retryShare resends only that one', async () => {
    api.post.mockImplementation((url, body) => {
      if (url === '/documents') return Promise.resolve({ data: { document: { id: 'd5' } } });
      if (body?.email === 'missing@test.com') {
        return Promise.reject({ response: { status: 404 } });
      }
      return Promise.resolve({ data: {} });
    });

    const { result } = renderHook(() => useUploads(), { wrapper: UploadProvider });

    let batchId;
    act(() => {
      batchId = result.current.addFiles([{ file: makeFile(), title: 'D5' }]);
      result.current.setSharePlan(batchId, [
        { email: 'missing@test.com', permission: 'view' },
        { email: 'bob@test.com', permission: 'view' },
      ]);
    });

    await waitFor(() =>
      expect(result.current.jobs[0]?.shareResults.some((s) => s.state === 'failed')).toBe(true)
    );
    expect(result.current.jobs[0].shareResults[0].error).toBe('Could not share with missing@test.com');
    expect(result.current.jobs[0].shareResults[1].state).toBe('shared');

    api.post.mockResolvedValueOnce({ data: {} });
    await act(async () => {
      await result.current.retryShare(result.current.jobs[0].id, 'missing@test.com');
    });
    expect(result.current.jobs[0].shareResults[0].state).toBe('shared');
  });
});
