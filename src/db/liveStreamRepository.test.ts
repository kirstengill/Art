import assert from 'node:assert/strict';
import test from 'node:test';
import {
  listPublicLiveStreamClasses,
  recomputeLiveStreamViewerStats,
} from './liveStreamRepository.ts';
import type { SupabaseDataClient } from '../lib/supabase-server.ts';

test('recomputes active viewer stats for only the requested class', async () => {
  const rows: Record<string, Array<Record<string, unknown>>> = {
    live_session_participants: [
      { class_id: 'class-1', participant_id: 'viewer-1', role: 'viewer', left_at: null },
      { class_id: 'class-1', participant_id: 'artist-1', role: 'artist', left_at: null },
      { class_id: 'class-1', participant_id: 'viewer-2', role: 'viewer', left_at: '2026-12-01T10:00:00Z' },
      { class_id: 'class-2', participant_id: 'viewer-3', role: 'viewer', left_at: null },
    ],
    live_stream_classes: [
      { id: 'class-1', peak_viewer_count: 4 },
      { id: 'class-2', peak_viewer_count: 1 },
    ],
  };
  const updates: Array<{ table: string; values: Record<string, unknown> }> = [];
  const db = {
    from: (table: string) => {
      const filters: Array<(row: Record<string, unknown>) => boolean> = [];
      let updatedValues: Record<string, unknown> | null = null;
      const query = {
        select: () => query,
        update: (values: Record<string, unknown>) => {
          updatedValues = values;
          return query;
        },
        eq: (column: string, value: unknown) => {
          filters.push((row) => row[column] === value);
          return query;
        },
        is: (column: string, value: unknown) => {
          filters.push((row) => row[column] === value);
          return query;
        },
        maybeSingle: async () => ({
          data: (rows[table] ?? []).filter((row) => filters.every((filter) => filter(row)))[0] ?? null,
          error: null,
        }),
        then: (
          resolve: (value: { data: Array<Record<string, unknown>> | null; error: null }) => unknown,
          reject?: (reason: unknown) => unknown
        ) => {
          if (updatedValues) updates.push({ table, values: updatedValues });
          return Promise.resolve({
            data: (rows[table] ?? []).filter((row) => filters.every((filter) => filter(row))),
            error: null,
          }).then(resolve, reject);
        },
      };
      return query;
    },
  } as unknown as SupabaseDataClient;

  await recomputeLiveStreamViewerStats(db, 'class-1');

  assert.deepEqual(updates, [
    { table: 'live_stream_classes', values: { viewer_count: 1, peak_viewer_count: 4 } },
  ]);
});

test('includes the artist name on public live classes', async () => {
  const rows: Record<string, Array<Record<string, unknown>>> = {
    live_stream_classes: [
      {
        id: 'class-1',
        title: 'Live painting',
        description: '',
        cover_image_url: null,
        category: 'painting',
        is_public: true,
        status: 'live',
        scheduled_at: null,
        actual_start_at: '2026-12-14T10:00:00Z',
        ended_at: null,
        livekit_room: 'room-1',
        viewer_count: 3,
        peak_viewer_count: 3,
        total_viewer_minutes: 0,
        created_by: 'artist-1',
        created_at: '2026-12-14T09:00:00Z',
        updated_at: '2026-12-14T10:00:00Z',
      },
    ],
    profiles: [{ id: 'artist-1', full_name: 'Alex Artist' }],
  };
  const db = {
    from: (table: string) => {
      const filters: Array<(row: Record<string, unknown>) => boolean> = [];
      const query = {
        select: () => query,
        eq: (column: string, value: unknown) => {
          filters.push((row) => row[column] === value);
          return query;
        },
        in: (column: string, values: unknown[]) => {
          filters.push((row) => values.includes(row[column]));
          return query;
        },
        then: (
          resolve: (value: { data: Array<Record<string, unknown>> | null; error: null }) => unknown,
          reject?: (reason: unknown) => unknown
        ) => Promise.resolve({
          data: (rows[table] ?? []).filter((row) => filters.every((filter) => filter(row))),
          error: null,
        }).then(resolve, reject),
      };
      return query;
    },
  } as unknown as SupabaseDataClient;

  const classes = await listPublicLiveStreamClasses(db);

  assert.equal(classes[0]?.createdByName, 'Alex Artist');
});
