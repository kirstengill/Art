import { Router } from 'express';
import {
  optionalAuth,
  requireAuth,
  requireAdmin,
  type AuthRequest,
} from '../middleware/auth.ts';
import { getSupabaseServiceClient } from '../lib/supabase-server.ts';
import * as liveKitTokenService from '../services/livekitToken.ts';
import * as liveStreamRepository from '../db/liveStreamRepository.ts';
import type {
  LiveStreamClass,
  LiveStreamInput,
  LiveStreamMessageKind,
  LiveStreamReactionType,
  LiveInteractionMediaType,
  LiveInteractionRequest,
} from '../types/liveStreaming.ts';
import { TrackSource } from 'livekit-server-sdk';

const router = Router();

type DbClient = ReturnType<typeof getSupabaseServiceClient>;

interface ProfileContext {
  uid: string;
  role: string;
  fullName: string | null;
}

async function dbFor(req: AuthRequest): Promise<DbClient> {
  if (req.supabase) return req.supabase;
  return getSupabaseServiceClient();
}

async function loadProfileContext(req: AuthRequest): Promise<ProfileContext | null> {
  if (!req.user) return null;
  const db = await dbFor(req);
  const { data, error } = await db
    .from('profiles')
    .select('id, full_name, role')
    .eq('id', req.user.uid)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return {
    uid: data.id,
    role: String((data as { role?: string }).role ?? ''),
    fullName: (data as { full_name?: string | null }).full_name ?? null,
  };
}

function isAdminContext(context: ProfileContext | null): boolean {
  return Boolean(context && context.role === 'admin');
}

async function requireClassAccess(
  db: DbClient,
  classId: string,
  context: ProfileContext | null
): Promise<LiveStreamClass> {
  const liveClass = await liveStreamRepository.getLiveStreamClassById(db, classId);
  if (!context) {
    if (!liveClass.isPublic) {
      throw new Error('Forbidden: this live class is not publicly accessible.');
    }
    return liveClass;
  }
  if (isAdminContext(context)) return liveClass;
  if (!liveClass.isPublic && liveClass.createdBy !== context.uid) {
    throw new Error('Forbidden: you can only access your own live classes.');
  }
  return liveClass;
}

function getLiveKitUrl(): string {
  const url = process.env.LIVEKIT_URL;
  if (!url) throw new Error('LiveKit URL is not configured.');
  return url;
}

async function mintViewerToken(
  liveClass: LiveStreamClass,
  context: ProfileContext | null
): Promise<{ token: string; url: string; identity: string }> {
  if (!liveClass.livekitRoom) {
    throw new Error('LiveKit room is not configured for this live class.');
  }
  const identity = context?.uid ?? `guest-${crypto.randomUUID()}`;
  const token = await liveKitTokenService.mintLiveKitToken({
    identity,
    name: context?.fullName ?? undefined,
    room: liveClass.livekitRoom,
    canPublish: false,
    canSubscribe: true,
    canPublishData: false,
  });
  return { token, url: getLiveKitUrl(), identity };
}

async function mintArtistToken(
  liveClass: LiveStreamClass,
  context: ProfileContext
): Promise<{ token: string; url: string }> {
  if (!liveClass.livekitRoom) {
    throw new Error('LiveKit room is not configured for this live class.');
  }
  if (context.role !== 'admin' && liveClass.createdBy !== context.uid) {
    throw new Error('Forbidden: only the class artist or an administrator can publish.');
  }
  const token = await liveKitTokenService.mintLiveKitToken({
    identity: context.uid,
    name: context.fullName ?? undefined,
    room: liveClass.livekitRoom,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
  });
  return { token, url: getLiveKitUrl() };
}

async function isRateLimited(
  db: DbClient,
  senderId: string,
  windowSeconds: number
): Promise<boolean> {
  const since = new Date(Date.now() - windowSeconds * 1000).toISOString();
  const { data, error } = await db
    .from('live_chat_messages')
    .select('id')
    .eq('sender_id', senderId)
    .gte('created_at', since);
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

function statusForError(message: string): number {
  if (/not found/i.test(message)) return 404;
  if (message.startsWith('Forbidden')) return 403;
  if (message.includes('Too many')) return 429;
  if (/^(LIVEKIT_|LiveKit|Unable to create LiveKit room)/i.test(message)) return 503;
  if (/must be|required|invalid|between/i.test(message)) return 400;
  return 500;
}

function sendError(res: { status: (code: number) => { json: (body: unknown) => void } }, message: string) {
  const status = statusForError(message);
  res.status(status).json({ error: message });
}

function mapInteractionRequest(row: Record<string, unknown>): LiveInteractionRequest {
  return {
    id: String(row.id),
    classId: String(row.class_id),
    requesterId: String(row.requester_id),
    requesterName: typeof row.requester_name === 'string' ? row.requester_name : null,
    mediaType: row.media_type as LiveInteractionMediaType,
    status: row.status as LiveInteractionRequest['status'],
    createdAt: String(row.created_at),
  };
}

async function requireLiveStreamHost(
  liveClass: LiveStreamClass,
  context: ProfileContext | null
): Promise<void> {
  if (!context || (context.role !== 'admin' && liveClass.createdBy !== context.uid)) {
    throw new Error('Forbidden: only the class artist or an administrator can manage interaction requests.');
  }
}

// ---------------------------------------------------------------------------
// Class lifecycle routes
// ---------------------------------------------------------------------------

router.post('/live-streams', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.supabase) throw new Error('Supabase database access is not configured.');
    const payload = req.body || {};
    const input = {
      title: payload.title,
      description: payload.description,
      category: payload.category,
      isPublic: payload.isPublic,
      coverImageUrl: payload.coverImageUrl ?? null,
    };
    const context = await loadProfileContext(req);
    if (!context) throw new Error('Unable to verify account status.');
    const liveClass = await liveStreamRepository.createLiveStreamClass(
      req.supabase,
      context.uid,
      input as LiveStreamInput
    );
    res.status(201).json({ class: liveClass });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to create live class.';
    if (/already exists/i.test(message)) {
      res.status(409).json({ error: message });
      return;
    }
    sendError(res, message);
  }
});

router.get('/live-streams', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const db = await dbFor(req);
    const classes = await liveStreamRepository.listPublicLiveStreamClasses(db);
    res.json({ classes });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load live classes.';
    sendError(res, message);
  }
});

router.get('/live-streams/mine', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.supabase) throw new Error('Supabase database access is not configured.');
    const context = await loadProfileContext(req);
    if (!context) throw new Error('Unable to verify account status.');
    const classes = await liveStreamRepository.listMyLiveStreamClasses(req.supabase, context.uid);
    res.json({ classes });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load live classes.';
    sendError(res, message);
  }
});

router.get('/live-streams/:id', optionalAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.supabase) throw new Error('Supabase database access is not configured.');
    const context = await loadProfileContext(req);
    const liveClass = await requireClassAccess(req.supabase, req.params.id, context);
    res.json({ class: liveClass });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load live class.';
    if (/not found/i.test(message)) {
      res.status(404).json({ error: message });
      return;
    }
    sendError(res, message);
  }
});

router.post('/live-streams/:id/start', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.supabase) throw new Error('Supabase database access is not configured.');
    const context = await loadProfileContext(req);
    if (!context) throw new Error('Unable to verify account status.');
    const db = await dbFor(req);
    const liveClass = await requireClassAccess(db, req.params.id, context);
    if (context.role !== 'admin' && liveClass.createdBy !== context.uid) {
      throw new Error('Forbidden: only the class artist or an administrator can start the broadcast.');
    }
    if (!['draft', 'scheduled', 'ready'].includes(liveClass.status)) {
      throw new Error('Live stream class must be in draft, scheduled or ready state to start.');
    }
    const roomName = liveClass.livekitRoom ?? `louvre-singa-${liveClass.id}`;
    await liveKitTokenService.createLiveKitRoom(roomName);
    const classWithRoom = await liveStreamRepository.updateLiveStreamStatus(
      db,
      liveClass.id,
      'live',
      { livekit_room: roomName, actual_start_at: new Date().toISOString() }
    );
    res.json({ class: classWithRoom });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to start live class.';
    if (/not found/i.test(message)) {
      res.status(404).json({ error: message });
      return;
    }
    if (message.startsWith('Forbidden')) {
      res.status(403).json({ error: message });
      return;
    }
    sendError(res, message);
  }
});

router.post('/live-streams/:id/token', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.supabase) throw new Error('Supabase database access is not configured.');
    const context = await loadProfileContext(req);
    if (!context) throw new Error('Unable to verify account status.');
    const db = await dbFor(req);
    const liveClass = await requireClassAccess(db, req.params.id, context);
    const payload = req.body || {};
    if (payload.role !== 'artist' && payload.role !== 'viewer') {
      res.status(400).json({ error: 'Token role must be artist or viewer.' });
      return;
    }
    if (payload.role === 'artist') {
      if (!['live', 'ending'].includes(liveClass.status)) {
        res.status(400).json({ error: 'Artist tokens require the class to be live.' });
        return;
      }
      const { token, url } = await mintArtistToken(liveClass, context);
      res.json({ token, url, classId: liveClass.id, mode: 'artist' });
      return;
    }
    if (!['live', 'ready', 'ending'].includes(liveClass.status)) {
      res.status(400).json({ error: 'Viewer tokens require a live class.' });
      return;
    }
    const { token, url } = await mintViewerToken(liveClass, context);
    res.json({ token, url, classId: liveClass.id, mode: 'viewer' });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to issue LiveKit token.';
    if (/not found/i.test(message)) {
      res.status(404).json({ error: message });
      return;
    }
    if (message.startsWith('Forbidden')) {
      res.status(403).json({ error: message });
      return;
    }
    if (message.startsWith('LiveKit')) {
      res.status(503).json({ error: message });
      return;
    }
    sendError(res, message);
  }
});

router.post('/live-streams/:id/join', optionalAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.supabase) throw new Error('Supabase database access is not configured.');
    const context = await loadProfileContext(req);
    const payload = req.body || {};
    const joinRole = payload.role === 'artist' ? 'artist' : 'viewer';
    const db = await dbFor(req);
    const liveClass = await requireClassAccess(db, req.params.id, context);
    if (!['live', 'ready', 'ending'].includes(liveClass.status)) {
      throw new Error('Forbidden: the class is not live.');
    }
    if (joinRole === 'artist') {
      if (!context || (context.role !== 'admin' && liveClass.createdBy !== context.uid)) {
        throw new Error('Forbidden: only the class artist or an administrator can join as artist.');
      }
      if (!liveClass.livekitRoom) {
        throw new Error('LiveKit room is not configured for this live class.');
      }
      const { token, url } = await mintArtistToken(liveClass, context);
      await liveStreamRepository.registerLiveStreamParticipant(
        getSupabaseServiceClient(),
        liveClass.id,
        context.uid,
        'artist'
      );
      const updated = await liveStreamRepository.getLiveStreamClassById(db, liveClass.id);
      res.json({ class: updated, token, url, mode: 'artist', participantId: context.uid });
      return;
    }
    if (!liveClass.livekitRoom) {
      throw new Error('LiveKit room is not configured for this live class.');
    }
    const viewerToken = await mintViewerToken(liveClass, context);
    await liveStreamRepository.registerLiveStreamParticipant(
      getSupabaseServiceClient(),
      liveClass.id,
      viewerToken.identity,
      'viewer'
    );
    const updated = await liveStreamRepository.getLiveStreamClassById(db, liveClass.id);
    res.json({
      class: updated,
      token: viewerToken.token,
      url: viewerToken.url,
      mode: 'viewer',
      participantId: viewerToken.identity,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to join live class.';
    if (/not found/i.test(message)) {
      res.status(404).json({ error: message });
      return;
    }
    if (message.startsWith('Forbidden')) {
      res.status(403).json({ error: message });
      return;
    }
    sendError(res, message);
  }
});

router.post('/live-streams/:id/leave', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const payload = req.body || {};
    const participantId = payload.participantId;
    if (typeof participantId !== 'string' || participantId.length === 0) {
      res.status(400).json({ error: 'participantId is required.' });
      return;
    }
    const context = await loadProfileContext(req);
    if (
      (context && context.role !== 'admin' && participantId !== context.uid) ||
      (!context && !participantId.startsWith('guest-'))
    ) {
      throw new Error('Forbidden: you can only leave your own live session.');
    }
    const db = await dbFor(req);
    await liveStreamRepository.unregisterLiveStreamParticipant(
      getSupabaseServiceClient(),
      req.params.id,
      participantId
    );
    const serviceDb = getSupabaseServiceClient();
    const { error: requestError } = await serviceDb
      .from('live_interaction_requests')
      .update({ status: 'ended', updated_at: new Date().toISOString() })
      .eq('class_id', req.params.id)
      .eq('requester_id', participantId)
      .in('status', ['requested', 'approved']);
    if (requestError) throw new Error(requestError.message);
    const liveClass = await liveStreamRepository.getLiveStreamClassById(db, req.params.id);
    res.json({ class: liveClass });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to leave live class.';
    if (/not found/i.test(message)) {
      res.status(404).json({ error: message });
      return;
    }
    sendError(res, message);
  }
});

router.post('/live-streams/:id/end', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.supabase) throw new Error('Supabase database access is not configured.');
    const context = await loadProfileContext(req);
    if (!context) throw new Error('Unable to verify account status.');
    const db = await dbFor(req);
    const liveClass = await requireClassAccess(db, req.params.id, context);
    if (context.role !== 'admin' && liveClass.createdBy !== context.uid) {
      throw new Error('Forbidden: only the class artist or an administrator can end the broadcast.');
    }
    if (!['live', 'ready', 'ending'].includes(liveClass.status)) {
      throw new Error('Live stream class must be live to end the broadcast.');
    }
    await liveStreamRepository.updateLiveStreamStatus(
      db,
      liveClass.id,
      'completed',
      { ended_at: new Date().toISOString() }
    );
    const serviceDb = getSupabaseServiceClient();
    const { error: participantError } = await serviceDb
      .from('live_session_participants')
      .update({ left_at: new Date().toISOString() })
      .eq('class_id', liveClass.id);
    if (participantError) throw new Error(participantError.message);
    await liveStreamRepository.recomputeLiveStreamViewerStats(serviceDb, liveClass.id);
    const classWithEnded = await liveStreamRepository.getLiveStreamClassById(db, liveClass.id);
    res.json({ class: classWithEnded });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to end live class.';
    if (/not found/i.test(message)) {
      res.status(404).json({ error: message });
      return;
    }
    if (message.startsWith('Forbidden')) {
      res.status(403).json({ error: message });
      return;
    }
    if (/must be live/.test(message)) {
      res.status(400).json({ error: message });
      return;
    }
    sendError(res, message);
  }
});

router.post('/live-streams/:id/cancel', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.supabase) throw new Error('Supabase database access is not configured.');
    const context = await loadProfileContext(req);
    if (!context) throw new Error('Unable to verify account status.');
    const db = await dbFor(req);
    const liveClass = await requireClassAccess(db, req.params.id, context);
    if (context.role !== 'admin' && liveClass.createdBy !== context.uid) {
      throw new Error('Forbidden: only the class artist or an administrator can cancel the class.');
    }
    if (liveClass.livekitRoom) {
      try {
        await liveKitTokenService.deleteLiveKitRoom(liveClass.livekitRoom);
      } catch {
        // Best-effort room cleanup.
      }
    }
    const classWithEnded = await liveStreamRepository.updateLiveStreamStatus(
      db,
      liveClass.id,
      'cancelled',
      { ended_at: new Date().toISOString() }
    );
    res.json({ class: classWithEnded });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to cancel live class.';
    if (/not found/i.test(message)) {
      res.status(404).json({ error: message });
      return;
    }
    if (message.startsWith('Forbidden')) {
      res.status(403).json({ error: message });
      return;
    }
    sendError(res, message);
  }
});

router.get('/live-streams/:id/viewers', optionalAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.supabase) throw new Error('Supabase database access is not configured.');
    const db = await dbFor(req);
    const context = await loadProfileContext(req);
    const liveClass = await requireClassAccess(db, req.params.id, context);
    const viewers = await liveStreamRepository.getLiveStreamViewers(
      getSupabaseServiceClient(),
      liveClass.id
    );
    res.json({ viewers });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load viewers.';
    if (/not found/i.test(message)) {
      res.status(404).json({ error: message });
      return;
    }
    sendError(res, message);
  }
});

router.post('/live-streams/:id/interaction-requests', requireAuth, async (req: AuthRequest, res) => {
  try {
    const context = await loadProfileContext(req);
    if (!context) throw new Error('Unable to verify account status.');
    const db = getSupabaseServiceClient();
    const liveClass = await requireClassAccess(db, req.params.id, context);
    if (!['live', 'ending'].includes(liveClass.status)) {
      throw new Error('Forbidden: interaction requests are only available during a live broadcast.');
    }
    if (liveClass.createdBy === context.uid) {
      throw new Error('Forbidden: the host cannot request an interaction with themselves.');
    }
    const mediaType = req.body?.mediaType;
    if (mediaType !== 'audio' && mediaType !== 'video') {
      res.status(400).json({ error: 'Interaction type must be audio or video.' });
      return;
    }
    const { data: participant, error: participantError } = await db
      .from('live_session_participants')
      .select('participant_id')
      .eq('class_id', liveClass.id)
      .eq('participant_id', context.uid)
      .eq('role', 'viewer')
      .is('left_at', null)
      .maybeSingle();
    if (participantError) throw new Error(participantError.message);
    if (!participant) throw new Error('Forbidden: join the live class before requesting to speak.');

    const { data: existing, error: existingError } = await db
      .from('live_interaction_requests')
      .select('*')
      .eq('class_id', liveClass.id)
      .eq('requester_id', context.uid)
      .in('status', ['requested', 'approved'])
      .maybeSingle();
    if (existingError) throw new Error(existingError.message);
    if (existing) {
      res.json({ request: mapInteractionRequest(existing as Record<string, unknown>) });
      return;
    }
    const { data, error } = await db
      .from('live_interaction_requests')
      .insert({
        class_id: liveClass.id,
        requester_id: context.uid,
        requester_name: context.fullName,
        media_type: mediaType,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    res.status(201).json({ request: mapInteractionRequest(data as Record<string, unknown>) });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to request a live interaction.';
    if (/not found/i.test(message)) {
      res.status(404).json({ error: message });
      return;
    }
    if (message.startsWith('Forbidden')) {
      res.status(403).json({ error: message });
      return;
    }
    sendError(res, message);
  }
});

router.get('/live-streams/:id/interaction-request', requireAuth, async (req: AuthRequest, res) => {
  try {
    const context = await loadProfileContext(req);
    if (!context) throw new Error('Unable to verify account status.');
    const db = getSupabaseServiceClient();
    const liveClass = await requireClassAccess(db, req.params.id, context);
    const { data, error } = await db
      .from('live_interaction_requests')
      .select('*')
      .eq('class_id', liveClass.id)
      .eq('requester_id', context.uid)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message);
    res.json({
      request: data ? mapInteractionRequest(data as Record<string, unknown>) : null,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load interaction request.';
    if (/not found/i.test(message)) {
      res.status(404).json({ error: message });
      return;
    }
    sendError(res, message);
  }
});

router.get('/live-streams/:id/interaction-requests', requireAuth, async (req: AuthRequest, res) => {
  try {
    const context = await loadProfileContext(req);
    if (!context) throw new Error('Unable to verify account status.');
    const db = getSupabaseServiceClient();
    const liveClass = await requireClassAccess(db, req.params.id, context);
    await requireLiveStreamHost(liveClass, context);
    const { data, error } = await db
      .from('live_interaction_requests')
      .select('*')
      .eq('class_id', liveClass.id)
      .in('status', ['requested', 'approved'])
      .order('created_at', { ascending: true });
    if (error) throw new Error(error.message);
    res.json({
      requests: ((data ?? []) as Array<Record<string, unknown>>).map(mapInteractionRequest),
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load interaction requests.';
    if (/not found/i.test(message)) {
      res.status(404).json({ error: message });
      return;
    }
    if (message.startsWith('Forbidden')) {
      res.status(403).json({ error: message });
      return;
    }
    sendError(res, message);
  }
});

router.post(
  '/live-streams/:id/interaction-requests/:requestId/token',
  requireAuth,
  async (req: AuthRequest, res) => {
    try {
      const context = await loadProfileContext(req);
      if (!context) throw new Error('Unable to verify account status.');
      const db = getSupabaseServiceClient();
      const liveClass = await requireClassAccess(db, req.params.id, context);
      if (!['live', 'ending'].includes(liveClass.status) || !liveClass.livekitRoom) {
        throw new Error('Forbidden: the live broadcast is not available.');
      }
      const { data, error } = await db
        .from('live_interaction_requests')
        .select('*')
        .eq('id', req.params.requestId)
        .eq('class_id', liveClass.id)
        .eq('requester_id', context.uid)
        .eq('status', 'approved')
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) throw new Error('Forbidden: this interaction has not been approved.');
      const mediaType = (data as { media_type: LiveInteractionMediaType }).media_type;
      const token = await liveKitTokenService.mintLiveKitToken({
        identity: context.uid,
        name: context.fullName ?? undefined,
        room: liveClass.livekitRoom,
        canPublish: true,
        canSubscribe: true,
        canPublishData: false,
        publishSources: [
          ...(mediaType === 'video' ? [TrackSource.CAMERA] : []),
          TrackSource.MICROPHONE,
        ],
        ttlSeconds: 3600,
      });
      res.json({ token, url: getLiveKitUrl(), mediaType });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to issue interaction token.';
      if (/not found/i.test(message)) {
        res.status(404).json({ error: message });
        return;
      }
      if (message.startsWith('Forbidden')) {
        res.status(403).json({ error: message });
        return;
      }
      sendError(res, message);
    }
  }
);

router.post(
  '/live-streams/:id/interaction-requests/:requestId/end',
  requireAuth,
  async (req: AuthRequest, res) => {
    try {
      const context = await loadProfileContext(req);
      if (!context) throw new Error('Unable to verify account status.');
      const db = getSupabaseServiceClient();
      const liveClass = await requireClassAccess(db, req.params.id, context);
      const { data: current, error: currentError } = await db
        .from('live_interaction_requests')
        .select('*')
        .eq('id', req.params.requestId)
        .eq('class_id', liveClass.id)
        .in('status', ['requested', 'approved'])
        .maybeSingle();
      if (currentError) throw new Error(currentError.message);
      if (!current) throw new Error('Interaction request not found or already ended.');
      const interaction = current as Record<string, unknown>;
      if (
        interaction.requester_id !== context.uid &&
        context.role !== 'admin' &&
        liveClass.createdBy !== context.uid
      ) {
        throw new Error('Forbidden: only the attendee or class host can end this interaction.');
      }
      if (interaction.status === 'approved' && liveClass.livekitRoom) {
        await liveKitTokenService.revokeLiveKitParticipantPublishing(
          liveClass.livekitRoom,
          String(interaction.requester_id)
        );
      }
      const { data, error } = await db
        .from('live_interaction_requests')
        .update({ status: 'ended', updated_at: new Date().toISOString() })
        .eq('id', req.params.requestId)
        .eq('class_id', liveClass.id)
        .in('status', ['requested', 'approved'])
        .select('*')
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) throw new Error('Interaction request not found or already ended.');
      res.json({ request: mapInteractionRequest(data as Record<string, unknown>) });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to end live interaction.';
      if (/not found/i.test(message)) {
        res.status(404).json({ error: message });
        return;
      }
      if (message.startsWith('Forbidden')) {
        res.status(403).json({ error: message });
        return;
      }
      sendError(res, message);
    }
  }
);

router.post(
  '/live-streams/:id/interaction-requests/:requestId/:decision',
  requireAuth,
  async (req: AuthRequest, res) => {
    try {
      const context = await loadProfileContext(req);
      if (!context) throw new Error('Unable to verify account status.');
      const db = getSupabaseServiceClient();
      const liveClass = await requireClassAccess(db, req.params.id, context);
      await requireLiveStreamHost(liveClass, context);
      if (!['live', 'ending'].includes(liveClass.status)) {
        throw new Error('Forbidden: the live broadcast has ended.');
      }
      if (req.params.decision !== 'approve' && req.params.decision !== 'decline') {
        res.status(400).json({ error: 'Decision must be approve or decline.' });
        return;
      }
      const { data, error } = await db
        .from('live_interaction_requests')
        .update({
          status: req.params.decision === 'approve' ? 'approved' : 'declined',
          updated_at: new Date().toISOString(),
        })
        .eq('id', req.params.requestId)
        .eq('class_id', liveClass.id)
        .eq('status', 'requested')
        .select('*')
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) throw new Error('Interaction request not found or already handled.');
      res.json({ request: mapInteractionRequest(data as Record<string, unknown>) });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to respond to interaction request.';
      if (/not found/i.test(message)) {
        res.status(404).json({ error: message });
        return;
      }
      if (message.startsWith('Forbidden')) {
        res.status(403).json({ error: message });
        return;
      }
      sendError(res, message);
    }
  }
);

// ---------------------------------------------------------------------------
// Chat, reactions, reports
// ---------------------------------------------------------------------------

router.post('/live-streams/:id/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.supabase) throw new Error('Supabase database access is not configured.');
    const context = await loadProfileContext(req);
    if (!context) throw new Error('Unable to verify account status.');
    const db = await dbFor(req);
    const liveClass = await requireClassAccess(db, req.params.id, context);
    const payload = req.body || {};
    if (typeof payload.body !== 'string' || payload.body.trim().length < 1 || payload.body.trim().length > 1000) {
      res.status(400).json({ error: 'Message must be between 1 and 1000 characters.' });
      return;
    }
    if (payload.kind === 'announcement') {
      if (context.role !== 'admin' && liveClass.createdBy !== context.uid) {
        throw new Error('Forbidden: only the class artist or an administrator can post announcements.');
      }
    }
    if (await isRateLimited(db, context.uid, 5)) {
      res.status(429).json({ error: 'Too many messages. Please wait a moment.' });
      return;
    }
    const kind: LiveStreamMessageKind = payload.kind === 'announcement' || payload.kind === 'system'
      ? payload.kind
      : 'chat';
    const { data, error } = await db
      .from('live_chat_messages')
      .insert({
        class_id: liveClass.id,
        sender_id: context.uid,
        sender_name: context.fullName,
        sender_role: 'viewer',
        kind,
        body: payload.body.trim(),
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    res.status(201).json({ message: data });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to send live message.';
    if (/not found/i.test(message)) {
      res.status(404).json({ error: message });
      return;
    }
    if (message.startsWith('Forbidden')) {
      res.status(403).json({ error: message });
      return;
    }
    if (/Too many/.test(message)) {
      res.status(429).json({ error: message });
      return;
    }
    sendError(res, message);
  }
});

router.delete('/live-streams/:id/messages/:messageId', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.supabase) throw new Error('Supabase database access is not configured.');
    const context = await loadProfileContext(req);
    if (!context) throw new Error('Unable to verify account status.');
    const db = await dbFor(req);
    const liveClass = await requireClassAccess(db, req.params.id, context);
    const messageId = req.params.messageId;
    const { data, error } = await db
      .from('live_chat_messages')
      .select('*')
      .eq('id', messageId)
      .eq('class_id', liveClass.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new Error('Live chat message not found.');
    const senderId = (data as { sender_id: string | null }).sender_id;
    const isSender = context.uid === senderId;
    const isAdmin = isAdminContext(context);
    if (!isSender && !isAdmin) {
      throw new Error('Forbidden: only the message sender or an administrator can delete the message.');
    }
    await db
      .from('live_chat_messages')
      .update({ is_hidden: true, deleted_at: new Date().toISOString() })
      .eq('id', messageId);
    res.json({ id: messageId });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete live message.';
    if (/not found/i.test(message)) {
      res.status(404).json({ error: message });
      return;
    }
    if (message.startsWith('Forbidden')) {
      res.status(403).json({ error: message });
      return;
    }
    sendError(res, message);
  }
});

router.post('/live-streams/:id/reactions', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.supabase) throw new Error('Supabase database access is not configured.');
    const context = await loadProfileContext(req);
    if (!context) throw new Error('Unable to verify account status.');
    const db = await dbFor(req);
    const liveClass = await requireClassAccess(db, req.params.id, context);
    const payload = req.body || {};
    const allowed: LiveStreamReactionType[] = ['like', 'heart', 'clap', 'fire'];
    if (!allowed.includes(payload.type)) {
      res.status(400).json({ error: 'Reaction type must be like, heart, clap or fire.' });
      return;
    }
    const { data, error } = await db
      .from('live_reactions')
      .select('id')
      .eq('class_id', liveClass.id)
      .eq('sender_id', context.uid)
      .eq('type', payload.type)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (data) {
      res.json({ reaction: data });
      return;
    }
    const { data: inserted, error: insertError } = await db
      .from('live_reactions')
      .insert({ class_id: liveClass.id, sender_id: context.uid, type: payload.type })
      .select('*')
      .single();
    if (insertError) throw new Error(insertError.message);
    res.status(201).json({ reaction: inserted });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to send reaction.';
    if (/Reaction type/.test(message)) {
      res.status(400).json({ error: message });
      return;
    }
    if (/not found/i.test(message)) {
      res.status(404).json({ error: message });
      return;
    }
    sendError(res, message);
  }
});

router.post('/live-streams/:id/reports', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.supabase) throw new Error('Supabase database access is not configured.');
    const context = await loadProfileContext(req);
    if (!context) throw new Error('Unable to verify account status.');
    const db = await dbFor(req);
    const liveClass = await requireClassAccess(db, req.params.id, context);
    const payload = req.body || {};
    if (typeof payload.reason !== 'string' || payload.reason.trim().length < 1 || payload.reason.trim().length > 300) {
      res.status(400).json({ error: 'Report reason must be between 1 and 300 characters.' });
      return;
    }
    const { data, error } = await db
      .from('live_session_reports')
      .insert({
        class_id: liveClass.id,
        reporter_id: context.uid,
        reason: payload.reason.trim(),
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    res.status(201).json({ report: data });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to report live class.';
    if (/not found/i.test(message)) {
      res.status(404).json({ error: message });
      return;
    }
    sendError(res, message);
  }
});

// ---------------------------------------------------------------------------
// Admin routes
// ---------------------------------------------------------------------------

router.get('/admin/live-streams', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    if (!req.supabase) throw new Error('Supabase database access is not configured.');
    const db = await dbFor(req);
    const classes = await liveStreamRepository.listAllLiveStreamClasses(db);
    res.json({ classes });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load live streams.';
    sendError(res, message);
  }
});

router.get('/admin/live-streams/reported', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    if (!req.supabase) throw new Error('Supabase database access is not configured.');
    const db = await dbFor(req);
    const { data, error } = await db
      .from('live_session_reports')
      .select('id, class_id, reporter_id, reason, status, created_at')
      .eq('status', 'open');
    if (error) throw new Error(error.message);
    res.json({ reports: data ?? [] });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load reports.';
    sendError(res, message);
  }
});

router.get('/admin/live-streams/analytics', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    if (!req.supabase) throw new Error('Supabase database access is not configured.');
    const db = await dbFor(req);
    const analytics = await liveStreamRepository.getLiveStreamAnalytics(db);
    res.json({ analytics });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load analytics.';
    sendError(res, message);
  }
});

router.post('/admin/live-streams/:id/terminate', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    if (!req.supabase) throw new Error('Supabase database access is not configured.');
    const db = await dbFor(req);
    const liveClass = await liveStreamRepository.getLiveStreamClassById(db, req.params.id);
    await db
      .from('live_session_participants')
      .update({ left_at: new Date().toISOString() })
      .eq('class_id', liveClass.id);
    const classWithEnded = await liveStreamRepository.updateLiveStreamStatus(
      db,
      liveClass.id,
      'completed',
      { ended_at: new Date().toISOString() }
    );
    await db
      .from('live_session_reports')
      .update({ status: 'resolved' })
      .eq('class_id', liveClass.id)
      .eq('status', 'open');
    res.json({ class: classWithEnded });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to terminate live class.';
    if (/not found/i.test(message)) {
      res.status(404).json({ error: message });
      return;
    }
    sendError(res, message);
  }
});

export default router;
