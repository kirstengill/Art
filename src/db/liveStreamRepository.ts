import type { SupabaseDataClient } from '../lib/supabase-server.ts';
import type {
  LiveStreamCategory,
  LiveStreamClass,
  LiveStreamInput,
  LiveStreamStatus,
} from '../types/liveStreaming.ts';

export const LIVE_STREAM_STATUSES: LiveStreamStatus[] = [
  'draft',
  'scheduled',
  'ready',
  'live',
  'ending',
  'completed',
  'cancelled',
  'failed',
];

export const LIVE_STREAM_CATEGORIES: LiveStreamCategory[] = [
  'painting',
  'sculpture',
  'music',
  'dance',
  'performance',
  'other',
];

export interface LiveStreamRow {
  id: string;
  title: string;
  description: string;
  cover_image_url: string | null;
  category: LiveStreamCategory;
  is_public: boolean;
  status: LiveStreamStatus;
  scheduled_at: string | null;
  actual_start_at: string | null;
  ended_at: string | null;
  livekit_room: string | null;
  viewer_count: number;
  peak_viewer_count: number;
  total_viewer_minutes: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

type QueryResult<T> = { data: T | null; error: { message: string } | null };

type MaybeSingleResult<T> = QueryResult<T>;

function isError(error: unknown): error is { message: string } {
  return Boolean(error) && typeof (error as { message?: unknown }).message === 'string';
}

function toResult<T>(value: T | null, error: unknown): QueryResult<T> {
  if (error) {
    if (isError(error)) return { data: null, error };
    throw new Error('Unexpected database error.');
  }
  return { data: value, error: null };
}

export function validateLiveStreamInput(input: LiveStreamInput): LiveStreamInput {
  if (!input || typeof input !== 'object') {
    throw new Error('Live stream input is required.');
  }
  if (typeof input.title !== 'string' || input.title.trim().length < 1 || input.title.trim().length > 180) {
    throw new Error('Live stream title must be between 1 and 180 characters.');
  }
  if (typeof input.description !== 'string') {
    throw new Error('Live stream description must be a string.');
  }
  if (!LIVE_STREAM_CATEGORIES.includes(input.category)) {
    throw new Error('Live stream category is invalid.');
  }
  if (typeof input.isPublic !== 'boolean') {
    throw new Error('Live stream visibility must be a boolean.');
  }
  if (input.coverImageUrl !== undefined && input.coverImageUrl !== null && typeof input.coverImageUrl !== 'string') {
    throw new Error('Live stream cover image must be a string or null.');
  }
  return input;
}

function mapLiveStreamRow(row: LiveStreamRow): LiveStreamClass {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    coverImageUrl: row.cover_image_url,
    category: row.category,
    isPublic: row.is_public,
    status: row.status,
    scheduledAt: row.scheduled_at,
    actualStartAt: row.actual_start_at,
    endedAt: row.ended_at,
    livekitRoom: row.livekit_room,
    viewerCount: row.viewer_count,
    peakViewerCount: row.peak_viewer_count,
    totalViewerMinutes: row.total_viewer_minutes,
    createdBy: row.created_by,
    createdByName: null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function getCreatorNames(
  db: SupabaseDataClient,
  classes: LiveStreamClass[]
): Promise<Map<string, string>> {
  const creatorIds = [...new Set(
    classes.flatMap((liveClass) => liveClass.createdBy ? [liveClass.createdBy] : [])
  )];
  if (creatorIds.length === 0) return new Map();

  const { data, error } = await db
    .from('profiles')
    .select('id, full_name')
    .in('id', creatorIds);
  if (error) throw new Error(error.message);
  return new Map(
    ((data ?? []) as Array<{ id: string; full_name: string | null }>)
      .map((profile) => [profile.id, profile.full_name ?? ''])
      .filter((entry): entry is [string, string] => entry[1].length > 0)
  );
}

export async function createLiveStreamClass(
  db: SupabaseDataClient,
  userId: string,
  input: LiveStreamInput
): Promise<LiveStreamClass> {
  validateLiveStreamInput(input);
  const { data: existing, error } = await db
    .from('live_stream_classes')
    .select('id, title')
    .eq('created_by', userId);
  if (error) throw new Error(error.message);
  const rows = (existing ?? []) as Array<{ id: string; title: string }>;
  const duplicate = rows.find(
    (row) => row.title.trim().toLowerCase() === input.title.trim().toLowerCase()
  );
  if (duplicate) {
    throw new Error('A live class with this title already exists.');
  }
  const values = {
    title: input.title.trim(),
    description: input.description,
    cover_image_url: input.coverImageUrl ?? null,
    category: input.category,
    is_public: input.isPublic,
    status: 'draft',
    created_by: userId,
  };
  const { data, error: insertError } = await db
    .from('live_stream_classes')
    .insert(values)
    .select('*')
    .single();
  if (insertError) throw new Error(insertError.message);
  return mapLiveStreamRow(data as LiveStreamRow);
}

export async function getLiveStreamClassById(
  db: SupabaseDataClient,
  id: string
): Promise<LiveStreamClass> {
  const { data, error } = await db
    .from('live_stream_classes')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error('Live stream class not found.');
  const liveClass = mapLiveStreamRow(data as LiveStreamRow);
  const creatorNames = await getCreatorNames(db, [liveClass]);
  return {
    ...liveClass,
    createdByName: creatorNames.get(liveClass.createdBy ?? '') ?? null,
  };
}

export async function listPublicLiveStreamClasses(
  db: SupabaseDataClient
): Promise<LiveStreamClass[]> {
  const { data, error } = await db
    .from('live_stream_classes')
    .select('*')
    .eq('is_public', true);
  if (error) throw new Error(error.message);
  const classes = ((data ?? []) as LiveStreamRow[])
    .filter((row) => row.status !== 'draft')
    .map(mapLiveStreamRow);
  const creatorNames = await getCreatorNames(db, classes);
  return classes.map((liveClass) => ({
    ...liveClass,
    createdByName: creatorNames.get(liveClass.createdBy ?? '') ?? null,
  }));
}

export async function listMyLiveStreamClasses(
  db: SupabaseDataClient,
  userId: string
): Promise<LiveStreamClass[]> {
  const { data, error } = await db
    .from('live_stream_classes')
    .select('*')
    .eq('created_by', userId);
  if (error) throw new Error(error.message);
  const classes = ((data ?? []) as LiveStreamRow[]).map(mapLiveStreamRow);
  const creatorNames = await getCreatorNames(db, classes);
  return classes.map((liveClass) => ({
    ...liveClass,
    createdByName: creatorNames.get(liveClass.createdBy ?? '') ?? null,
  }));
}

export async function listAllLiveStreamClasses(
  db: SupabaseDataClient
): Promise<LiveStreamClass[]> {
  const { data, error } = await db.from('live_stream_classes').select('*');
  if (error) throw new Error(error.message);
  return ((data ?? []) as LiveStreamRow[]).map(mapLiveStreamRow);
}

export async function updateLiveStreamStatus(
  db: SupabaseDataClient,
  id: string,
  status: LiveStreamStatus,
  patch: Record<string, unknown> = {}
): Promise<LiveStreamClass> {
  const { data, error } = await db
    .from('live_stream_classes')
    .update({ status, ...patch })
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return mapLiveStreamRow(data as LiveStreamRow);
}

export async function registerLiveStreamParticipant(
  db: SupabaseDataClient,
  classId: string,
  participantId: string,
  role: 'artist' | 'viewer'
): Promise<void> {
  const { error } = await db
    .from('live_session_participants')
    .upsert(
      {
        class_id: classId,
        participant_id: participantId,
        role,
        joined_at: new Date().toISOString(),
        left_at: null,
      },
      { onConflict: 'class_id,participant_id' }
    );
  if (error) throw new Error(error.message);
  await recomputeLiveStreamViewerStats(db, classId);
}

export async function unregisterLiveStreamParticipant(
  db: SupabaseDataClient,
  classId: string,
  participantId: string
): Promise<void> {
  const { error } = await db
    .from('live_session_participants')
    .update({ left_at: new Date().toISOString() })
    .eq('class_id', classId)
    .eq('participant_id', participantId);
  if (error) throw new Error(error.message);
  await recomputeLiveStreamViewerStats(db, classId);
}

export async function getLiveStreamViewers(
  db: SupabaseDataClient,
  classId: string
): Promise<Array<{ participantId: string; role: 'artist' | 'viewer' }>> {
  const { data, error } = await db
    .from('live_session_participants')
    .select('participant_id, role')
    .eq('class_id', classId)
    .is('left_at', null);
  if (error) throw new Error(error.message);
  return ((data ?? []) as Array<{ participant_id: string; role: string }>).map((row) => ({
    participantId: row.participant_id,
    role: row.role as 'artist' | 'viewer',
  }));
}

export async function recomputeLiveStreamViewerStats(
  db: SupabaseDataClient,
  classId: string
): Promise<void> {
  const { data, error } = await db
    .from('live_session_participants')
    .select('participant_id, role, left_at')
    .eq('class_id', classId)
    .is('left_at', null);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as Array<{ participant_id: string; role: string; left_at: string | null }>;
  const activeCount = rows.filter((row) => row.role === 'viewer').length;
  const { data: current, error: currentError } = await db
    .from('live_stream_classes')
    .select('peak_viewer_count')
    .eq('id', classId)
    .maybeSingle();
  if (currentError) throw new Error(currentError.message);
  const peak = Math.max(Number((current as { peak_viewer_count: number } | null)?.peak_viewer_count ?? 0), activeCount);
  await db
    .from('live_stream_classes')
    .update({ viewer_count: activeCount, peak_viewer_count: peak })
    .eq('id', classId);
}

export async function getLiveStreamAnalytics(
  db: SupabaseDataClient
): Promise<{
  totalClasses: number;
  activeClasses: number;
  completedClasses: number;
  cancelledClasses: number;
  failedClasses: number;
  totalBroadcastingHours: number;
  averageBroadcastDurationMinutes: number;
  totalViewers: number;
  peakConcurrentViewers: number;
  mostActiveArtistId: string | null;
  mostViewedClassId: string | null;
}> {
  const { data, error } = await db.from('live_stream_classes').select('*');
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as LiveStreamRow[];
  const withDuration = rows.filter(
    (row) => row.actual_start_at && row.ended_at
  );
  const totalSeconds = withDuration.reduce((sum, row) => {
    const start = new Date(row.actual_start_at as string).getTime();
    const end = new Date(row.ended_at as string).getTime();
    return sum + Math.max(0, end - start) / 1000;
  }, 0);
  const totalHours = totalSeconds / 3600;
  const averageMinutes =
    withDuration.length > 0 ? (totalSeconds / 60 / withDuration.length) : 0;
  const totalViewers = rows.reduce((sum, row) => sum + (row.viewer_count ?? 0), 0);
  let peakConcurrentViewers = 0;
  for (const row of rows) peakConcurrentViewers = Math.max(peakConcurrentViewers, row.viewer_count ?? 0);
  const artistCounts = new Map<string, number>();
  for (const row of rows) {
    if (row.created_by) {
      artistCounts.set(row.created_by, (artistCounts.get(row.created_by) ?? 0) + 1);
    }
  }
  let mostActiveArtistId: string | null = null;
  let mostActiveCount = 0;
  for (const [artistId, count] of artistCounts) {
    if (count > mostActiveCount) {
      mostActiveArtistId = artistId;
      mostActiveCount = count;
    }
  }
  let mostViewedClassId: string | null = null;
  let mostViewedCount = -1;
  for (const row of rows) {
    if (row.viewer_count > mostViewedCount) {
      mostViewedCount = row.viewer_count;
      mostViewedClassId = row.id;
    }
  }
  return {
    totalClasses: rows.length,
    activeClasses: rows.filter((row) => row.status === 'live' || row.status === 'ending').length,
    completedClasses: rows.filter((row) => row.status === 'completed').length,
    cancelledClasses: rows.filter((row) => row.status === 'cancelled').length,
    failedClasses: rows.filter((row) => row.status === 'failed').length,
    totalBroadcastingHours: totalHours,
    averageBroadcastDurationMinutes: averageMinutes,
    totalViewers,
    peakConcurrentViewers,
    mostActiveArtistId,
    mostViewedClassId,
  };
}
