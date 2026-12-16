import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useArtVerse } from '../context/ArtVerseContext';
import { artverseApi } from '../services/artverseApi';
import LiveCameraFacingToggle from '../components/LiveCameraFacingToggle';
import { AudioTrack, LiveKitRoom, useTracks, VideoTrack, TrackToggle } from '@livekit/components-react';
import { Track } from 'livekit-client';
import {
  fetchLiveStreamMessages,
  fetchLiveStreamParticipants,
  fetchLiveStreamReactions,
  mergeLiveRows,
  subscribeToLiveStreamMessages,
  subscribeToLiveStreamParticipants,
  subscribeToLiveStreamReactions,
} from '../lib/liveStreamRealtime';
import { supabase } from '../lib/supabase';
import type {
  LiveChatMessage,
  LiveReaction,
  LiveStreamClass,
  LiveStreamInput,
  LiveStreamJoinResult,
  LiveInteractionRequest,
} from '../types/liveStreaming';

type LiveChatEntry = Partial<LiveChatMessage> & { sender_name?: string | null };

const REACTION_OPTIONS: Array<{ type: LiveReaction['type']; emoji: string; label: string }> = [
  { type: 'like', emoji: '👍', label: 'Like' },
  { type: 'heart', emoji: '❤️', label: 'Love' },
  { type: 'clap', emoji: '👏', label: 'Applause' },
  { type: 'fire', emoji: '🔥', label: 'Amazing' },
];

function StudioStage() {
  const tracks = useTracks([Track.Source.Camera, Track.Source.Microphone], {
    onlySubscribed: true,
  });
  const cameraTracks = tracks.filter((track) => track.source === Track.Source.Camera);
  return (
    <div className={`relative aspect-video overflow-hidden rounded-xl bg-black/70 ${cameraTracks.length > 1 ? 'grid grid-cols-2' : ''}`}>
      {cameraTracks.length > 0 ? (
        cameraTracks.map((track) => (
          <VideoTrack
            key={track.publication.trackSid}
            trackRef={track}
            className="h-full w-full object-contain"
          />
        ))
      ) : (
        <div className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-white/55">
          Camera preview will appear here when the broadcast connects.
        </div>
      )}
      {tracks
        .filter((track) => track.source === Track.Source.Microphone)
        .map((track) => (
          <AudioTrack key={track.publication.trackSid} trackRef={track} />
        ))}
    </div>
  );
}

export default function LiveStreamStudioPage() {
  const { currentUser } = useArtVerse();
  const [form, setForm] = useState<{
    title: string;
    description: string;
    category: LiveStreamInput['category'];
    isPublic: boolean;
    coverImageUrl: string | null;
  }>({ title: '', description: '', category: 'painting', isPublic: true, coverImageUrl: null });
  const [classes, setClasses] = useState<Array<LiveStreamClass>>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [liveClass, setLiveClass] = useState<LiveStreamClass | null>(null);
  const [join, setJoin] = useState<LiveStreamJoinResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [viewers, setViewers] = useState<Array<{ participantId: string; role: string }>>([]);
  const [hasLoadedViewers, setHasLoadedViewers] = useState(false);
  const [liveMessages, setLiveMessages] = useState<LiveChatEntry[]>([]);
  const [liveReactions, setLiveReactions] = useState<Array<Partial<LiveReaction>>>([]);
  const [interactionRequests, setInteractionRequests] = useState<LiveInteractionRequest[]>([]);
  const [interactionBusyIds, setInteractionBusyIds] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const result = await artverseApi.fetchMyLiveStreams();
        if (!cancelled) setClasses(result.classes);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load classes.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedId || !join) return;
    const interval = window.setInterval(() => {
      const start = liveClass?.actualStartAt;
      if (start) {
        setElapsed(Math.max(0, Math.floor((Date.now() - new Date(start).getTime()) / 1000)));
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [selectedId, join, liveClass?.actualStartAt]);

  useEffect(() => {
    if (!selectedId) return undefined;
    let active = true;
    setViewers([]);
    setHasLoadedViewers(false);
    const handleParticipants = (rows: Array<Record<string, unknown>>) => {
      if (!active) return;
      setViewers(rows.map((row) => ({
        participantId: String(row.participant_id),
        role: String(row.role),
      })));
      setHasLoadedViewers(true);
    };
    const channel = subscribeToLiveStreamParticipants(selectedId, handleParticipants);
    void fetchLiveStreamParticipants(selectedId, handleParticipants).catch((err: unknown) => {
      if (active) setError(err instanceof Error ? err.message : 'Unable to load live viewers.');
    });
    return () => {
      active = false;
      if (channel) void supabase?.removeChannel(channel);
    };
  }, [selectedId]);

  useEffect(() => {
    if (!selectedId || !join?.participantId) {
      setLiveMessages([]);
      setLiveReactions([]);
      setInteractionRequests([]);
      return undefined;
    }

    let active = true;
    setLiveMessages([]);
    setLiveReactions([]);
    const messageChannel = subscribeToLiveStreamMessages(selectedId, (row) => {
      if (active) {
        setLiveMessages((previous) => mergeLiveRows(previous, [row as LiveChatEntry]));
      }
    });
    const reactionChannel = subscribeToLiveStreamReactions(selectedId, (row) => {
      if (active) {
        setLiveReactions((previous) =>
          mergeLiveRows(previous, [row as Partial<LiveReaction>])
        );
      }
    });
    void Promise.all([
      fetchLiveStreamMessages(selectedId),
      fetchLiveStreamReactions(selectedId),
    ]).then(([messageRows, reactionRows]) => {
      if (!active) return;
      setLiveMessages((previous) =>
        mergeLiveRows(previous, messageRows as LiveChatEntry[])
      );
      setLiveReactions((previous) => mergeLiveRows(
        previous,
        reactionRows as Array<Partial<LiveReaction>>
      ));
    }).catch((loadError: unknown) => {
      if (active) {
        setError(
          loadError instanceof Error ? loadError.message : 'Unable to load live activity.'
        );
      }
    });
    return () => {
      active = false;
      if (messageChannel) void supabase?.removeChannel(messageChannel);
      if (reactionChannel) void supabase?.removeChannel(reactionChannel);
    };
  }, [selectedId, join?.participantId]);

  useEffect(() => {
    if (!selectedId || !join?.participantId) {
      setInteractionRequests([]);
      return undefined;
    }
    let active = true;
    const loadRequests = async () => {
      try {
        const result = await artverseApi.fetchLiveInteractionRequests(selectedId);
        if (active) setInteractionRequests(result.requests);
      } catch (requestError) {
        if (active) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'Unable to load attendee interaction requests.'
          );
        }
      }
    };
    void loadRequests();
    const interval = window.setInterval(() => void loadRequests(), 3000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [selectedId, join?.participantId]);

  const createClass = async () => {
    try {
      const result = await artverseApi.createLiveStream(form);
      setClasses((prev) => [result.class, ...prev]);
      setMessage('Live class created. Use "Start broadcast" to go live.');
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create live class.');
    }
  };

  const startBroadcast = async (id: string) => {
    try {
      const result = await artverseApi.startLiveStream(id);
      setLiveClass(result.class);
      setClasses((previous) => previous.map((item) => item.id === id ? result.class : item));
      setError(null);
      await joinAsArtist(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start broadcast.');
    }
  };

  const joinAsArtist = async (id: string) => {
    try {
      const result = await artverseApi.joinLiveStream(id, 'artist');
      setJoin(result);
      setLiveClass(result.class);
      setSelectedId(id);
      setClasses((previous) => previous.map((item) => item.id === id ? result.class : item));
      setMessage('Connected to the broadcast.');
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to join broadcast.');
    }
  };

  const endBroadcast = async (id: string) => {
    try {
      const result = await artverseApi.endLiveStream(id);
      setJoin(null);
      setSelectedId(null);
      setViewers([]);
      setHasLoadedViewers(false);
      setLiveMessages([]);
      setLiveReactions([]);
      setInteractionRequests([]);
      setLiveClass(result.class);
      setClasses((previous) => previous.map((item) => item.id === id ? result.class : item));
      setMessage('Broadcast ended.');
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to end broadcast.');
    }
  };

  const respondToInteraction = async (
    request: LiveInteractionRequest,
    decision: 'approve' | 'decline' | 'end'
  ) => {
    if (!selectedId) return;
    setInteractionBusyIds((previous) => [...previous, request.id]);
    try {
      const result = decision === 'end'
        ? await artverseApi.endLiveInteraction(selectedId, request.id)
        : await artverseApi.respondToLiveInteractionRequest(selectedId, request.id, decision);
      setInteractionRequests((previous) => previous.map((item) =>
        item.id === result.request.id ? result.request : item
      ));
      setError(null);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to update the attendee interaction request.'
      );
    } finally {
      setInteractionBusyIds((previous) => previous.filter((id) => id !== request.id));
    }
  };

  if (!currentUser || currentUser.role !== 'artist') {
    return (
      <div className="min-h-[60vh] bg-[#111315] p-8 text-white">
        <p>Only artists can create live classes.</p>
        <Link to="/live-streams" className="mt-4 inline-block text-sm text-[#D4AE62]">
          Return to live classes
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#111315] p-4 text-white">
      <div className="mx-auto max-w-2xl space-y-6">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#D4AE62]">
              Live streaming studio
            </p>
            <h1 className="font-serif text-3xl">Host a live class</h1>
            <p className="mt-2 max-w-lg text-sm leading-6 text-white/60">
              Create your class, then choose <strong className="text-white">Go live</strong> to connect your camera and microphone.
            </p>
          </div>
          <Link
            to="/live-streams"
            className="rounded-lg border border-white/15 px-3 py-2 text-xs text-white/70 transition hover:bg-white/5 hover:text-white"
          >
            Back to live classes
          </Link>
        </header>

        {message ? (
          <p role="status" className="rounded-xl border border-emerald-400/20 bg-emerald-950/30 p-3 text-sm text-emerald-100">
            {message}
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="rounded-xl border border-red-300/20 bg-red-950/30 p-3 text-sm text-red-100">
            {error}
          </p>
        ) : null}

        <section className="rounded-2xl border border-white/10 bg-[#191C20] p-5 shadow-[0_20px_60px_rgba(0,0,0,0.2)] backdrop-blur-xl">
          <h2 className="font-serif text-xl">1. Set up your class</h2>
          <div className="mt-3 space-y-2">
            <input
              placeholder="Class title"
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
              className="w-full rounded-lg border border-white/15 bg-[#111315] px-3 py-2 text-sm text-white placeholder:text-white/40"
            />
            <textarea
              placeholder="Description"
              rows={3}
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
              className="w-full rounded-lg border border-white/15 bg-[#111315] px-3 py-2 text-sm text-white placeholder:text-white/40"
            />
            <select
              value={form.category}
              onChange={(event) => setForm({ ...form, category: event.target.value as LiveStreamInput['category'] })}
              className="w-full rounded-lg border border-white/15 bg-[#111315] px-3 py-2 text-sm text-white"
            >
              <option value="painting">Painting</option>
              <option value="sculpture">Sculpture</option>
              <option value="music">Music</option>
              <option value="dance">Dance</option>
              <option value="performance">Performance</option>
              <option value="other">Other</option>
            </select>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.isPublic}
                onChange={(event) => setForm({ ...form, isPublic: event.target.checked })}
              />
              Public class
            </label>
            <input
              placeholder="Cover image URL (optional)"
              value={form.coverImageUrl ?? ''}
              onChange={(event) => setForm({ ...form, coverImageUrl: event.target.value || null })}
              className="w-full rounded-lg border border-white/15 bg-[#111315] px-3 py-2 text-sm text-white placeholder:text-white/40"
            />
            <button
              onClick={() => void createClass()}
              className="rounded-lg bg-[#B38B40] px-5 py-2 text-xs font-semibold text-white"
            >
              Create class
            </button>
          </div>
        </section>

        {(classes.length > 0 || selectedId) && (
          <section className="rounded-2xl border border-white/10 bg-[#191C20] p-5 shadow-[0_20px_60px_rgba(0,0,0,0.2)] backdrop-blur-xl">
            <h2 className="font-serif text-xl">2. Choose a class to broadcast</h2>
            <ul className="mt-2 space-y-2">
              {classes.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/10 px-3 py-2 text-sm">
                  <span>{item.title}</span>
                  <span className="flex gap-2">
                    {['draft', 'scheduled', 'ready'].includes(item.status) && (
                      <button
                        onClick={() => void startBroadcast(item.id)}
                        className="rounded-lg bg-emerald-700 px-3 py-1 text-xs text-white"
                      >
                        Go live
                      </button>
                    )}
                    {['live', 'ready', 'ending'].includes(item.status) && (
                      <button
                        onClick={() => void joinAsArtist(item.id)}
                        className="rounded-lg bg-[#B38B40] px-3 py-1 text-xs text-white"
                      >
                        Connect
                      </button>
                    )}
                    {item.status === 'live' && (
                      <button
                        onClick={() => void endBroadcast(item.id)}
                        className="rounded-lg border border-red-300 px-3 py-1 text-xs text-red-700"
                      >
                        End broadcast
                      </button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {selectedId && join ? (
          <section className="rounded-2xl border border-white/10 bg-[#191C20] p-5 shadow-[0_20px_60px_rgba(0,0,0,0.2)] backdrop-blur-xl">
            <h2 className="font-serif text-xl">You are live</h2>
            <p className="mt-1 text-sm text-white/65">
              Hosted by {liveClass?.createdByName || currentUser.fullName}
            </p>
            <div className="mt-2 flex flex-wrap gap-2 text-sm">
              <span>Live duration: {elapsed}s</span>
              <span>
                Viewers: {hasLoadedViewers
                  ? viewers.filter((viewer) => viewer.role === 'viewer').length
                  : liveClass?.viewerCount ?? 0}
              </span>
            </div>
            <LiveKitRoom
              token={join.token}
              serverUrl={join.url}
              connect={true}
              audio={true}
              video={true}
              onError={(roomError) => setError(roomError.message)}
              onMediaDeviceFailure={(failure, kind) => {
                setError(
                  `Unable to access the ${kind ?? 'camera or microphone'}${failure ? ` (${failure})` : ''}.`
                );
              }}
            >
              <div className="relative">
                <StudioStage />
                <div className="absolute bottom-3 right-3 z-10">
                  <LiveCameraFacingToggle
                    onError={(cameraError) => setError(cameraError)}
                  />
                </div>
              </div>
              <div className="mt-2 flex gap-2">
                <TrackToggle source={Track.Source.Camera}>Camera</TrackToggle>
                <TrackToggle source={Track.Source.Microphone}>Microphone</TrackToggle>
              </div>
            </LiveKitRoom>
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              <section className="rounded-xl border border-white/10 bg-black/10 p-4">
                <h3 className="font-serif text-lg">Live chat</h3>
                <div
                  role="log"
                  aria-live="polite"
                  className="mt-2 max-h-60 space-y-2 overflow-y-auto text-sm"
                >
                  {liveMessages.length === 0 ? (
                    <p className="text-white/50">No comments yet.</p>
                  ) : liveMessages.map((chatMessage, index) => (
                    <p key={chatMessage.id ?? index} className="break-words text-white/80">
                      <span className="font-semibold text-white">
                        {chatMessage.senderName ?? chatMessage.sender_name ?? 'Anonymous'}
                      </span>
                      :{' '}{chatMessage.body}
                    </p>
                  ))}
                </div>
              </section>
              <section className="rounded-xl border border-white/10 bg-black/10 p-4">
                <h3 className="font-serif text-lg">Live reactions</h3>
                <ul className="mt-2 space-y-2 text-sm">
                  {REACTION_OPTIONS.map(({ type, emoji, label }) => (
                    <li key={type} className="flex items-center justify-between text-white/80">
                      <span><span aria-hidden="true">{emoji}</span> {label}</span>
                      <span>{liveReactions.filter((reaction) => reaction.type === type).length}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
            <section className="mt-4 rounded-xl border border-white/10 bg-black/10 p-4">
              <h3 className="font-serif text-lg">Requests to join on stage</h3>
              <div className="mt-2 space-y-2 text-sm">
                {interactionRequests.length === 0 ? (
                  <p className="text-white/50">No attendee requests yet.</p>
                ) : interactionRequests.map((request) => (
                  <div
                    key={request.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 px-3 py-2"
                  >
                    <span>
                      {request.requesterName || 'Attendee'} · {request.mediaType} · {request.status}
                    </span>
                    <span className="flex gap-2">
                      {request.status === 'requested' ? (
                        <>
                          <button
                            disabled={interactionBusyIds.includes(request.id)}
                            onClick={() => void respondToInteraction(request, 'approve')}
                            className="rounded-lg bg-emerald-700 px-3 py-1 text-xs disabled:opacity-50"
                          >
                            Approve
                          </button>
                          <button
                            disabled={interactionBusyIds.includes(request.id)}
                            onClick={() => void respondToInteraction(request, 'decline')}
                            className="rounded-lg border border-white/20 px-3 py-1 text-xs disabled:opacity-50"
                          >
                            Decline
                          </button>
                        </>
                      ) : request.status === 'approved' ? (
                        <button
                          disabled={interactionBusyIds.includes(request.id)}
                          onClick={() => void respondToInteraction(request, 'end')}
                          className="rounded-lg border border-red-300/50 px-3 py-1 text-xs text-red-100 disabled:opacity-50"
                        >
                          End interaction
                        </button>
                      ) : null}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </section>
        ) : null}

      </div>
    </div>
  );
}
