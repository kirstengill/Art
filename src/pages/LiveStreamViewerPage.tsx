import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AudioTrack, LiveKitRoom, useTracks, VideoTrack } from '@livekit/components-react';
import { Track } from 'livekit-client';
import { useArtVerse } from '../context/ArtVerseContext';
import { artverseApi } from '../services/artverseApi';
import type {
  LiveChatMessage,
  LiveReaction,
  LiveStreamClass,
  LiveStreamJoinResult,
} from '../types/liveStreaming';
import {
  fetchLiveStreamMessages,
  fetchLiveStreamReactions,
  mergeLiveRows,
  subscribeToLiveStreamMessages,
  subscribeToLiveStreamReactions,
} from '../lib/liveStreamRealtime';
import { supabase } from '../lib/supabase';

type LiveChatEntry = Partial<LiveChatMessage> & { sender_name?: string | null };

const REACTION_OPTIONS: Array<{ type: LiveReaction['type']; emoji: string; label: string }> = [
  { type: 'like', emoji: '👍', label: 'Like' },
  { type: 'heart', emoji: '❤️', label: 'Love' },
  { type: 'clap', emoji: '👏', label: 'Applause' },
  { type: 'fire', emoji: '🔥', label: 'Amazing' },
];

function ViewerStage() {
  const tracks = useTracks([Track.Source.Camera, Track.Source.Microphone], {
    onlySubscribed: true,
  });
  const cameraTracks = tracks.filter((track) => track.source === Track.Source.Camera);
  return (
    <div className="relative aspect-video overflow-hidden rounded-2xl bg-black/90">
      {cameraTracks.length > 0 ? (
        cameraTracks.map((track) => (
          <VideoTrack
            key={track.publication.trackSid}
            trackRef={track}
            className="h-full w-full object-contain"
          />
        ))
      ) : (
        <div className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-white/60">
          Connected to the class. Waiting for the artist&apos;s video…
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

export default function LiveStreamViewerPage() {
  const { id } = useParams<{ id: string }>();
  const { currentUser } = useArtVerse();
  const [liveClass, setLiveClass] = useState<LiveStreamClass | null>(null);
  const [join, setJoin] = useState<LiveStreamJoinResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [interactionError, setInteractionError] = useState<string | null>(null);
  const [messages, setMessages] = useState<LiveChatEntry[]>([]);
  const [reactions, setReactions] = useState<Array<Partial<LiveReaction>>>([]);
  const [viewers, setViewers] = useState<Array<{ participantId: string; role: string }>>([]);
  const [hasLoadedViewers, setHasLoadedViewers] = useState(false);
  const [draft, setDraft] = useState('');
  const joiningClass = useRef<string | null>(null);

  useEffect(() => {
    if (!id) return undefined;
    let cancelled = false;
    joiningClass.current = null;

    const loadClass = async () => {
      try {
        const result = await artverseApi.getLiveStream(id);
        if (cancelled) return;
        setLiveClass(result.class);
        try {
          const viewerResult = await artverseApi.fetchLiveStreamViewers(id);
          if (cancelled) return;
          setViewers(viewerResult.viewers);
          setHasLoadedViewers(true);
        } catch (viewerError) {
          if (!cancelled) {
            setInteractionError(
              viewerError instanceof Error ? viewerError.message : 'Unable to load live viewers.'
            );
          }
        }
        if (['live', 'ready', 'ending'].includes(result.class.status)) {
          if (joiningClass.current === id) return;
          joiningClass.current = id;
          try {
            const joinResult = await artverseApi.joinLiveStream(id);
            if (cancelled) {
              void artverseApi.leaveLiveStream(id, joinResult.participantId).catch((leaveError: unknown) => {
                console.error('Unable to leave live class:', leaveError);
              });
              return;
            }
            setJoin(joinResult);
            setLiveClass(joinResult.class);
            setInteractionError(null);
          } catch (joinError) {
            joiningClass.current = null;
            if (!cancelled) {
              setInteractionError(
                joinError instanceof Error ? joinError.message : 'Unable to join live class.'
              );
            }
          }
        } else {
          joiningClass.current = null;
          setJoin(null);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : 'Failed to load live class.');
        }
      }
    };

    void loadClass();
    const interval = window.setInterval(() => void loadClass(), 5000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [id]);

  useEffect(() => {
    if (!id || !join?.participantId) return undefined;
    return () => {
      void artverseApi.leaveLiveStream(id, join.participantId).catch((leaveError: unknown) => {
        console.error('Unable to leave live class:', leaveError);
      });
    };
  }, [id, join?.participantId]);

  useEffect(() => {
    if (!liveClass?.id) return undefined;
    const classId = liveClass.id;
    let active = true;
    setMessages([]);
    setReactions([]);
    const messageChannel = subscribeToLiveStreamMessages(classId, (row) => {
      if (!active) return;
      setMessages((previous) => mergeLiveRows(previous, [row as LiveChatEntry]));
    });
    const reactionChannel = subscribeToLiveStreamReactions(classId, (row) => {
      if (!active) return;
      setReactions((previous) => mergeLiveRows(previous, [row as Partial<LiveReaction>]));
    });
    void Promise.all([
      fetchLiveStreamMessages(classId),
      fetchLiveStreamReactions(classId),
    ]).then(([messageRows, reactionRows]) => {
      if (!active) return;
      setMessages((previous) => mergeLiveRows(
        previous,
        messageRows as LiveChatEntry[]
      ));
      setReactions((previous) => mergeLiveRows(
        previous,
        reactionRows as Array<Partial<LiveReaction>>
      ));
    }).catch((loadError: unknown) => {
      if (active) {
        setInteractionError(
          loadError instanceof Error ? loadError.message : 'Unable to load live activity.'
        );
      }
    });
    return () => {
      active = false;
      if (messageChannel) void supabase?.removeChannel(messageChannel);
      if (reactionChannel) void supabase?.removeChannel(reactionChannel);
    };
  }, [liveClass?.id]);

  if (error) return <div className="p-8">{error}</div>;
  if (!liveClass) return <div className="p-8">Loading live class…</div>;

  const isLive = ['live', 'ready', 'ending'].includes(liveClass.status);
  const viewerCount = hasLoadedViewers
    ? viewers.filter((viewer) => viewer.role === 'viewer').length
    : liveClass.viewerCount;

  const sendMessage = async () => {
    if (!draft.trim()) return;
    if (!currentUser) {
      setInteractionError('Sign in to join the conversation.');
      return;
    }
    try {
      const result = await artverseApi.sendLiveMessage(liveClass.id, draft.trim());
      const message = result.message as LiveChatEntry;
      setMessages((previous) => previous.some((item) => item.id === message.id)
        ? previous
        : [...previous, message]);
      setDraft('');
      setInteractionError(null);
    } catch (sendError) {
      setInteractionError(
        sendError instanceof Error ? sendError.message : 'Unable to send your message.'
      );
    }
  };

  const sendReaction = async (type: LiveReaction['type']) => {
    if (!currentUser) {
      setInteractionError('Sign in to react to this live class.');
      return;
    }
    try {
      const result = await artverseApi.sendLiveReaction(liveClass.id, type);
      const reaction = { ...result.reaction as Partial<LiveReaction>, type };
      setReactions((previous) => previous.some((item) => item.id === reaction.id)
        ? previous
        : [...previous, reaction]);
      setInteractionError(null);
    } catch (reactionError) {
      setInteractionError(
        reactionError instanceof Error ? reactionError.message : 'Unable to send your reaction.'
      );
    }
  };

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: liveClass.title, url });
      else void navigator.clipboard?.writeText(url);
    } catch {
      void url;
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F3] text-[#141312] p-4">
      <div className="max-w-4xl mx-auto">
        <header className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h1 className="font-serif text-2xl">{liveClass.title}</h1>
            <p className="text-sm text-[#6B655E]">
              {liveClass.status === 'live' ? 'LIVE' : liveClass.status} · {viewerCount} viewer(s)
            </p>
            <p className="mt-1 text-sm text-[#6B655E]">
              Hosted by {liveClass.createdByName || 'Artist'}
            </p>
          </div>
          <button onClick={share} className="rounded-lg border border-[#e0d8c8] px-4 py-2 text-xs">Share</button>
        </header>

        {isLive && join ? (
          <LiveKitRoom
            token={join.token}
            serverUrl={join.url}
            connect={true}
            onError={(roomError) => setInteractionError(roomError.message)}
          >
            <ViewerStage />
          </LiveKitRoom>
        ) : (
          <div className="aspect-video rounded-2xl border border-[#e0d8c8] bg-black/20">
            {liveClass.status === 'completed'
              ? 'This live class has ended.'
              : 'Waiting for the broadcast to start…'}
          </div>
        )}

        <section className="mt-6 rounded-2xl border border-[#e7dece] bg-white p-4">
          <h2 className="font-serif text-lg">Live chat</h2>
          <div className="mt-2 max-h-72 overflow-y-auto space-y-1">
            {messages.map((message, index) => (
              <div key={message.id ?? index} className="rounded-lg bg-[#FAF8F3] px-3 py-1 text-sm">
                <span className="font-semibold">
                  {message.senderName ?? message.sender_name ?? 'Anonymous'}
                </span>
                :{' '}
                {message.body}
              </div>
            ))}
          </div>
          <div className="mt-2 flex gap-2">
            <input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => event.key === 'Enter' && void sendMessage()}
              placeholder="Send a message"
              className="flex-1 rounded-lg border border-[#e0d8c8] px-3 py-2 text-sm"
            />
            <button
              onClick={() => void sendMessage()}
              className="rounded-lg bg-[#B38B40] px-4 py-2 text-xs text-white"
            >
              Send
            </button>
          </div>
          {!currentUser && (
            <p className="mt-2 text-xs text-[#6B655E]">Sign in to join the conversation.</p>
          )}
        </section>

        <section className="mt-6 rounded-2xl border border-[#e7dece] bg-white p-4">
          <h2 className="font-serif text-lg">Reactions</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {REACTION_OPTIONS.map(({ type, emoji, label }) => {
              const count = reactions.filter((reaction) => reaction.type === type).length;
              return (
                <button
                  key={type}
                  onClick={() => void sendReaction(type)}
                  aria-label={`${label}, ${count} reactions`}
                  title={label}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#e0d8c8] px-3 py-2 text-sm transition hover:border-[#B38B40] hover:bg-[#FAF8F3]"
                >
                  <span aria-hidden="true" className="text-lg">{emoji}</span>
                  <span>{label}</span>
                  <span className="text-xs text-[#6B655E]">{count}</span>
                </button>
              );
            })}
          </div>
        </section>

        {interactionError ? <p className="mt-3 text-sm text-red-700">{interactionError}</p> : null}

        <section className="mt-6 rounded-2xl border border-[#e7dece] bg-white p-4">
          <h2 className="font-serif text-lg">Viewer presence</h2>
          <ul className="mt-2 text-sm">
            {viewers.map((viewer, index) => (
              <li key={viewer.participantId}>{viewer.role === 'artist' ? 'Artist' : `Viewer ${index + 1}`}</li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
