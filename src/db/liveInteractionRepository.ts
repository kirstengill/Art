import type { SupabaseDataClient } from '../lib/supabase-server.ts';
import type {
  LiveInteractionMediaType,
  LiveInteractionRequestStatus,
} from '../types/liveStreaming.ts';

export const ACTIVE_LIVE_INTERACTION_STATUSES = ['pending', 'approved'] as const;

export interface LiveInteractionRequestInput {
  classId: string;
  requesterId: string;
  requesterName: string | null;
  mediaType: LiveInteractionMediaType;
}

export interface LiveInteractionRequestRow extends Record<string, unknown> {
  id: string;
  class_id: string;
  requester_id: string;
  requester_name: string | null;
  media_type: LiveInteractionMediaType;
  status: LiveInteractionRequestStatus;
  created_at: string;
}

export async function findActiveLiveInteractionRequest(
  db: SupabaseDataClient,
  classId: string,
  requesterId: string
): Promise<LiveInteractionRequestRow | null> {
  const { data, error } = await db
    .from('live_interaction_requests')
    .select('*')
    .eq('class_id', classId)
    .eq('requester_id', requesterId)
    .in('status', ACTIVE_LIVE_INTERACTION_STATUSES)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as LiveInteractionRequestRow | null;
}

export async function createLiveInteractionRequest(
  db: SupabaseDataClient,
  input: LiveInteractionRequestInput
): Promise<{ request: LiveInteractionRequestRow; created: boolean }> {
  const existing = await findActiveLiveInteractionRequest(db, input.classId, input.requesterId);
  if (existing) return { request: existing, created: false };

  const { data, error } = await db
    .from('live_interaction_requests')
    .insert({
      class_id: input.classId,
      requester_id: input.requesterId,
      requester_name: input.requesterName,
      media_type: input.mediaType,
      status: 'pending',
    })
    .select('*')
    .single();
  if (error?.code === '23505') {
    const duplicate = await findActiveLiveInteractionRequest(db, input.classId, input.requesterId);
    if (duplicate) return { request: duplicate, created: false };
  }
  if (error) throw new Error(error.message);
  return { request: data as LiveInteractionRequestRow, created: true };
}

export async function listActiveLiveInteractionRequests(
  db: SupabaseDataClient,
  classId: string
): Promise<LiveInteractionRequestRow[]> {
  const { data, error } = await db
    .from('live_interaction_requests')
    .select('*')
    .eq('class_id', classId)
    .in('status', ACTIVE_LIVE_INTERACTION_STATUSES)
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as LiveInteractionRequestRow[];
}

export async function transitionLiveInteractionRequest(
  db: SupabaseDataClient,
  input: {
    classId: string;
    requestId: string;
    fromStatus: LiveInteractionRequestStatus;
    toStatus: LiveInteractionRequestStatus;
  }
): Promise<LiveInteractionRequestRow | null> {
  const { data, error } = await db
    .from('live_interaction_requests')
    .update({ status: input.toStatus, updated_at: new Date().toISOString() })
    .eq('id', input.requestId)
    .eq('class_id', input.classId)
    .eq('status', input.fromStatus)
    .select('*')
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as LiveInteractionRequestRow | null;
}
