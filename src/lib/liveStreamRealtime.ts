import { supabase } from './supabase';
import type { SupabaseDataClient } from './supabase-server';
import type { RealtimeChannel } from '@supabase/supabase-js';

export function subscribeToLiveStreamMessages(
  classId: string,
  onMessage: (message: Record<string, unknown>) => void
): RealtimeChannel | null {
  if (!supabase) return null;

  return supabase
    .channel(`live-messages:${classId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'live_chat_messages',
        filter: `class_id=eq.${classId}`,
      },
      (payload) => {
        const row = payload?.new as Record<string, unknown> | undefined;
        if (row) onMessage(row);
      }
    )
    .subscribe();
}

export function subscribeToLiveStreamReactions(
  classId: string,
  onReaction: (reaction: Record<string, unknown>) => void
): RealtimeChannel | null {
  if (!supabase) return null;

  return supabase
    .channel(`live-reactions:${classId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'live_reactions',
        filter: `class_id=eq.${classId}`,
      },
      (payload) => {
        const row = payload?.new as Record<string, unknown> | undefined;
        if (row) onReaction(row);
      }
    )
    .subscribe();
}

export function subscribeToLiveStreamParticipants(
  classId: string,
  onParticipants: (rows: Array<Record<string, unknown>>) => void
): RealtimeChannel | null {
  if (!supabase) return null;

  return supabase
    .channel(`live-participants:${classId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'live_session_participants',
        filter: `class_id=eq.${classId}`,
      },
      (payload) => {
        const row = payload?.new as Record<string, unknown> | undefined;
        if (row) {
          // Refetch participants so counts and identities stay consistent.
          void fetchLiveStreamParticipants(classId, onParticipants);
        }
      }
    )
    .subscribe();
}

export async function fetchLiveStreamParticipants(
  classId: string,
  onParticipants: (rows: Array<Record<string, unknown>>) => void
): Promise<void> {
  if (!supabase) return;
  const db = supabase as SupabaseDataClient;
  const { data, error } = await db
    .from('live_session_participants')
    .select('participant_id, role, left_at')
    .eq('class_id', classId);
  if (error) return;
  onParticipants((data ?? []) as Array<Record<string, unknown>>);
}
