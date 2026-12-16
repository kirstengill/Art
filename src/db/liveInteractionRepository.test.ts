import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createLiveInteractionRequest,
  listActiveLiveInteractionRequests,
  transitionLiveInteractionRequest,
  type LiveInteractionRequestRow,
} from './liveInteractionRepository.ts';
import type { SupabaseDataClient } from '../lib/supabase-server.ts';
import type { LiveInteractionMediaType } from '../types/liveStreaming.ts';

interface MockDatabaseOptions {
  rows?: LiveInteractionRequestRow[];
  insertError?: { code?: string; message: string };
  insertFailure?: Error;
  addDuplicateOnInsert?: LiveInteractionRequestRow;
}

function createMockDatabase(options: MockDatabaseOptions = {}) {
  const rows = [...(options.rows ?? [])];
  const inserts: Array<Record<string, unknown>> = [];
  const db = {
    from: () => {
      const filters: Array<(row: LiveInteractionRequestRow) => boolean> = [];
      let insertedValues: Record<string, unknown> | null = null;
      let updatedValues: Record<string, unknown> | null = null;
      const query = {
        select: () => query,
        eq: (column: string, value: unknown) => {
          filters.push((row) => row[column as keyof LiveInteractionRequestRow] === value);
          return query;
        },
        in: (column: string, values: readonly unknown[]) => {
          filters.push((row) => values.includes(row[column as keyof LiveInteractionRequestRow]));
          return query;
        },
        order: () => query,
        insert: (values: Record<string, unknown>) => {
          insertedValues = values;
          inserts.push(values);
          return query;
        },
        update: (values: Record<string, unknown>) => {
          updatedValues = values;
          return query;
        },
        maybeSingle: async () => {
          const row = rows.find((candidate) => filters.every((filter) => filter(candidate)));
          if (row && updatedValues) {
            Object.assign(row, updatedValues);
            return { data: row, error: null };
          }
          return { data: row ?? null, error: null };
        },
        then: (
          resolve: (value: { data: LiveInteractionRequestRow[]; error: null }) => unknown,
          reject?: (reason: unknown) => unknown
        ) => Promise.resolve({
          data: rows.filter((row) => filters.every((filter) => filter(row))),
          error: null,
        }).then(resolve, reject),
        single: async () => {
          if (options.insertFailure) throw options.insertFailure;
          if (options.insertError) {
            if (options.addDuplicateOnInsert) rows.push(options.addDuplicateOnInsert);
            return { data: null, error: options.insertError };
          }
          const row = {
            ...insertedValues,
            id: `request-${rows.length + 1}`,
            created_at: '2026-12-16T10:00:00.000Z',
          } as LiveInteractionRequestRow;
          rows.push(row);
          return { data: row, error: null };
        },
      };
      return query;
    },
  } as unknown as SupabaseDataClient;
  return { db, rows, inserts };
}

function activeRequest(
  status: 'pending' | 'approved' = 'pending',
  mediaType: LiveInteractionMediaType = 'audio'
): LiveInteractionRequestRow {
  return {
    id: 'existing-request',
    class_id: 'class-1',
    requester_id: 'user-1',
    requester_name: 'Viewer',
    media_type: mediaType,
    status,
    created_at: '2026-12-16T09:00:00.000Z',
  };
}

test('persists audio and video requests with the correct class and authenticated requester', async () => {
  for (const mediaType of ['audio', 'video'] as const) {
    const { db, inserts } = createMockDatabase();
    const result = await createLiveInteractionRequest(db, {
      classId: 'class-1',
      requesterId: 'user-1',
      requesterName: 'Viewer',
      mediaType,
    });

    assert.equal(result.created, true);
    assert.equal(result.request.status, 'pending');
    assert.equal(inserts[0]?.class_id, 'class-1');
    assert.equal(inserts[0]?.requester_id, 'user-1');
    assert.equal(inserts[0]?.media_type, mediaType);
  }
});

test('returns an existing active request instead of inserting a duplicate', async () => {
  const existing = activeRequest();
  const { db, inserts } = createMockDatabase({ rows: [existing] });

  const result = await createLiveInteractionRequest(db, {
    classId: 'class-1',
    requesterId: 'user-1',
    requesterName: 'Viewer',
    mediaType: 'video',
  });

  assert.equal(result.created, false);
  assert.equal(result.request.id, existing.id);
  assert.equal(inserts.length, 0);
});

test('recovers a concurrent duplicate insert using the active-request constraint', async () => {
  const duplicate = activeRequest('approved', 'video');
  const { db, inserts } = createMockDatabase({
    insertError: { code: '23505', message: 'duplicate active request' },
    addDuplicateOnInsert: duplicate,
  });

  const result = await createLiveInteractionRequest(db, {
    classId: 'class-1',
    requesterId: 'user-1',
    requesterName: 'Viewer',
    mediaType: 'audio',
  });

  assert.equal(result.created, false);
  assert.equal(result.request.id, duplicate.id);
  assert.equal(result.request.status, 'approved');
  assert.equal(inserts.length, 1);
});

test('host approval/rejection and attendee completion use the canonical statuses', async () => {
  const { db: approvalDb, rows: approvalRows } = createMockDatabase({ rows: [activeRequest()] });
  const approved = await transitionLiveInteractionRequest(approvalDb, {
    classId: 'class-1',
    requestId: 'existing-request',
    fromStatus: 'pending',
    toStatus: 'approved',
  });
  assert.equal(approved?.status, 'approved');
  assert.equal(approvalRows[0]?.status, 'approved');

  const { db: rejectionDb, rows: rejectionRows } = createMockDatabase({ rows: [activeRequest()] });
  const rejected = await transitionLiveInteractionRequest(rejectionDb, {
    classId: 'class-1',
    requestId: 'existing-request',
    fromStatus: 'pending',
    toStatus: 'rejected',
  });
  assert.equal(rejected?.status, 'rejected');
  assert.equal(rejectionRows[0]?.status, 'rejected');

  const completed = await transitionLiveInteractionRequest(approvalDb, {
    classId: 'class-1',
    requestId: 'existing-request',
    fromStatus: 'approved',
    toStatus: 'completed',
  });
  assert.equal(completed?.status, 'completed');
});

test('host request lists include pending and approved requests only', async () => {
  const { db } = createMockDatabase({
    rows: [
      activeRequest('pending'),
      { ...activeRequest('approved', 'video'), id: 'approved-request' },
      { ...activeRequest('pending'), id: 'rejected-request', status: 'rejected' },
    ],
  });

  const requests = await listActiveLiveInteractionRequests(db, 'class-1');

  assert.deepEqual(requests.map((request) => request.status), ['pending', 'approved']);
});

test('returns database insertion errors instead of reporting success', async () => {
  const { db } = createMockDatabase({
    insertError: { code: 'XX000', message: 'database unavailable' },
  });

  await assert.rejects(
    createLiveInteractionRequest(db, {
      classId: 'class-1',
      requesterId: 'user-1',
      requesterName: null,
      mediaType: 'audio',
    }),
    /database unavailable/
  );
});

test('surfaces network failures during insertion instead of returning a success-shaped response', async () => {
  const { db } = createMockDatabase({ insertFailure: new TypeError('fetch failed') });

  await assert.rejects(
    createLiveInteractionRequest(db, {
      classId: 'class-1',
      requesterId: 'user-1',
      requesterName: null,
      mediaType: 'video',
    }),
    /fetch failed/
  );
});
