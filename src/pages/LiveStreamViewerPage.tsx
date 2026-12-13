import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { LiveKitRoom, useTracks, VideoTrack } from '@livekit/components-react';
import { Track } from 'livekit-client';
import { useArtVerse } from '../context/ArtVerseContext';
import { artverseApi } from '../services/artverseApi';
import type { LiveStreamClass, LiveChatMessage, LiveReaction } from '../types/liveStreaming';
import {
  subscribeToLiveStreamMessages,
  subscribeToLiveStreamReactions,
  subscribeToLiveStreamParticipants,
} from '../lib/liveStreamRealtime';
import { supabase } from '../lib/supabase';

interface JoinResult {
  join: { class: LiveStreamClass; token: string; url: string; mode: 'viewer' | 'artist' };
}

function RemoteAudio({ publication }: { publication: unknown }) {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    if (!ref.current || !publication) return;
    const el = (publication as { attach: () => HTMLMediaElement }).attach();
    if (el) ref.current.appendChild(el);
    return () => {
      el.remove();
    };
  }, [publication]);
  return <audio ref={ref} style={{ display: 'none' }} />;
}

function ViewerStage() {
  const tracks = useTracks([Track.Source.Camera, Track.Source.Microphone], {
    onlySubscribed: true,
  });
  return (
    <>
      {tracks
        .filter((track) => track.source === Track.Source.Camera)
        .map((track) => (
          <VideoTrack key={track.publication.trackSid} trackRef={track} />
        ))}
      {tracks
        .filter((track) => track.source === Track.Source.Microphone)
        .map((track) => (
          <RemoteAudio key={track.publication.trackSid} publication={track} />
        ))}
    </>
  );
}

export default function LiveStreamViewerPage() {
  const { id } = useParams<{ id: string }>();
  const { currentUser } = useArtVerse();
  const [liveClass, setLiveClass] = useState<LiveStreamClass | null>(null);
  const [join, setJoin] = useState<{ token: string; url: string; mode: 'viewer' | 'artist' } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<Array<Partial<LiveChatMessage>>>([]);
  const [reactions, setReactions] = useState<Array<Partial<LiveReaction>>>([]);
  const [viewers, setViewers] = useState<Array<{ participantId: string; role: string }>>([]);
  const [draft, setDraft] = useState('');
  const [authPrompt, setAuthPrompt] = useState(false);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    (async () => {
      try {
        const result = await artverseApi.getLiveStream(id);
        if (cancelled) return;
        setLiveClass(result.class);
        if (['live', 'ready', 'ending'].includes(result.class.status)) {
          const joinResult = await artverseApi.joinLiveStream(id);
          if (cancelled) return;
          setJoin(joinResult.join);
          setLiveClass(joinResult.join.class);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load live class.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    if (!liveClass?.id) return undefined;
    const messageChannel = subscribeToLiveStreamMessages(liveClass.id, (row) => {
      setMessages((prev) => [...prev, row as Partial<LiveChatMessage>]);
    });
    const reactionChannel = subscribeToLiveStreamReactions(liveClass.id, (row) => {
      setReactions((prev) => [...prev, row as Partial<LiveReaction>]);
    });
    const participantChannel = subscribeToLiveStreamParticipants(liveClass.id, (rows) => {
      setViewers(
        (rows as Array<Record<string, unknown>>).map((row) => ({
          participantId: String(row.participant_id),
          role: String(row.role),
        }))
      );
    });
    return () => {
      messageChannel && supabase?.removeChannel(messageChannel);
      reactionChannel && supabase?.removeChannel(reactionChannel);
      participantChannel && supabase?.removeChannel(participantChannel);
    };
  }, [liveClass?.id]);

  if (error) return <div className="p-8">{error}</div>;
  if (!liveClass) return <div className="p-8">Loading live class…</div>;

  const isLive = ['live', 'ready', 'ending'].includes(liveClass.status);

  const sendMessage = async () => {
    if (!draft.trim()) return;
    if (!currentUser) {
      setAuthPrompt(true);
      return;
    }
    try {
      const result = await artverseApi.sendLiveMessage(liveClass.id, draft.trim());
      setMessages((prev) => [...prev, result.message as Partial<LiveChatMessage>]);
      setDraft('');
    } catch (err) {
      console.error(err);
    }
  };

  const sendReaction = async (type: LiveReaction['type']) => {
    if (!currentUser) {
      setAuthPrompt(true);
      return;
    }
    try {
      const result = await artverseApi.sendLiveReaction(liveClass.id, type);
      setReactions((prev) => [...prev, result.reaction as Partial<LiveReaction>]);
    } catch (err) {
      console.error(err);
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
              {liveClass.status === 'live' ? 'LIVE' : liveClass.status} · {liveClass.viewerCount} viewer(s)
            </p>
          </div>
          <button onClick={share} className="rounded-lg border border-[#e0d8c8] px-4 py-2 text-xs">Share</button>
        </header>

        {isLive && join ? (
          <LiveKitRoom token={join.token} serverUrl={join.url} connect={true}>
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
              <div key={index} className="rounded-lg bg-[#FAF8F3] px-3 py-1 text-sm">
                <span className="font-semibold">{message.senderName ?? 'Anonymous'}</span>
                {' '}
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
          <div className="mt-2 flex gap-2">
            {(['like', 'heart', 'clap', 'fire'] as const).map((type) => (
              <button
                key={type}
                onClick={() => void sendReaction(type)}
                className="rounded-lg border border-[#e0d8c8] px-3 py-1 text-xs capitalize"
              >
                {type}
              </button>
            ))}
          </div>
        </section>

        <section className="mt-6 rounded-2xl border border-[#e7dece] bg-white p-4">
          <h2 className="font-serif text-lg">Viewer presence</h2>
          <ul className="mt-2 text-sm">
            {viewers.map((viewer) => (
              <li key={viewer.participantId}>{viewer.participantId}</li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
