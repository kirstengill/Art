import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { artverseApi } from '../services/artverseApi';
import type { LiveStreamClass } from '../types/liveStreaming';

export default function LiveStreamListPage() {
  const [classes, setClasses] = useState<Array<LiveStreamClass>>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const result = await artverseApi.fetchLiveStreams();
        if (!cancelled) setClasses(result.classes);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load live classes.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) return <div className="p-8">{error}</div>;

  return (
    <div className="min-h-screen bg-[#FAF8F3] p-4 text-[#141312]">
      <div className="mx-auto max-w-3xl">
        <h1 className="font-serif text-3xl">Live Classes</h1>
        {classes.length === 0 ? (
          <p className="mt-4 text-[#6B655E]">No live classes yet.</p>
        ) : (
          <ul className="mt-4 space-y-2">
            {classes.map((item) => (
              <li key={item.id} className="rounded-xl border border-[#e7dece] bg-white p-4">
                <Link to={`/live-streams/${item.id}`} className="font-serif text-lg">
                  {item.title}
                </Link>
                <p className="text-sm text-[#6B655E]">{item.status}</p>
                <p className="text-sm text-[#6B655E]">{item.viewerCount} viewer(s)</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
