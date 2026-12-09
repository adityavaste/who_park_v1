// app/claim/[slug]/page.tsx
'use client';

import { Suspense, useEffect, useState, type SyntheticEvent } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';

function getAuthHeaders(): Record<string, string> {
  if (globalThis.window === undefined) return {};
  const token = localStorage.getItem('whopark_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function ClaimStickerContent() {
  const params = useParams();
  const router = useRouter();
  const slug = params?.slug as string;

  const [checkingAuth, setCheckingAuth] = useState(true);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  const [makeModel, setMakeModel] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/owner/vehicles', {
      credentials: 'include',
      cache: 'no-store',
      headers: getAuthHeaders(),
    })
      .then((res) => {
        setIsLoggedIn(res.ok);
        setCheckingAuth(false);
      })
      .catch(() => {
        setIsLoggedIn(false);
        setCheckingAuth(false);
      });
  }, []);

  async function handleActivate(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch('/api/owner/claim-sticker', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          tagSlug: slug,
          makeModel: makeModel.trim() || 'My Vehicle',
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Could not activate sticker.');
      }

      router.replace('/dashboard');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not activate sticker.');
      setSubmitting(false);
    }
  }

  if (checkingAuth) {
    return (
      <main className="min-h-screen bg-[#FFFDF2] flex items-center justify-center p-4">
        <div className="bg-white border-2 border-neutral-950 px-6 py-4 rounded-2xl shadow-[4px_4px_0px_#0a0a0a] flex items-center gap-3">
          <span className="w-3 h-3 rounded-full bg-yellow-400 animate-ping" />
          <span className="font-black text-base text-neutral-950">Checking Sticker...</span>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#FFFDF2] py-8 px-4 flex flex-col items-center justify-center text-neutral-950 selection:bg-yellow-300">
      <div className="max-w-sm w-full bg-white border-2 border-neutral-950 rounded-3xl p-6 shadow-[6px_6px_0px_#0a0a0a]">
        <div className="flex items-center justify-between mb-4">
          <span className="inline-flex items-center gap-1.5 bg-yellow-300 border border-neutral-950 px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
            <span>New Sticker</span>
          </span>
          <span className="font-mono font-bold text-xs bg-neutral-100 border border-neutral-950 px-2.5 py-0.5 rounded-lg">
            #{slug?.toUpperCase()}
          </span>
        </div>

        <h1 className="text-2xl font-black tracking-tight leading-tight text-neutral-950">
          Activate Your WHO PARK Sticker
        </h1>
        <p className="text-xs font-medium text-neutral-600 mt-1.5">
          No vehicle registration number required. Give your sticker a nickname so anyone can alert or call you privately.
        </p>

        {error && (
          <div className="mt-4 bg-rose-50 border-2 border-rose-600 text-rose-800 text-xs font-bold p-3 rounded-2xl">
            ⚠️ {error}
          </div>
        )}

        {!isLoggedIn ? (
          <div className="mt-6 space-y-3">
            <Link
              href={`/login?redirect=/claim/${slug}`}
              className="w-full block text-center bg-yellow-400 hover:bg-yellow-300 active:translate-y-0.5 text-neutral-950 font-black text-sm py-3.5 px-4 rounded-2xl border-2 border-neutral-950 shadow-[4px_4px_0px_#0a0a0a] transition"
            >
              Continue with Google to Activate →
            </Link>
            <p className="text-[11px] text-center font-semibold text-neutral-500">
              Takes 10 seconds • 100% Plate-Free Privacy
            </p>
          </div>
        ) : (
          <form onSubmit={handleActivate} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="claim-make-model"
                className="block text-xs font-bold text-neutral-700 mb-1"
              >
                Vehicle Nickname / Label *
              </label>
              <input
                id="claim-make-model"
                type="text"
                required
                placeholder="e.g. White Swift, Dad's Activa, Office Car"
                value={makeModel}
                onChange={(e) => setMakeModel(e.target.value)}
                className="w-full px-3.5 py-3 rounded-xl bg-white border-2 border-neutral-950 font-bold text-sm focus:outline-none focus:bg-yellow-50"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-yellow-400 hover:bg-yellow-300 active:translate-y-0.5 text-neutral-950 font-black text-sm py-3.5 px-4 rounded-xl border-2 border-neutral-950 shadow-[3px_3px_0px_#0a0a0a] transition disabled:opacity-50"
            >
              {submitting ? 'Activating Sticker...' : '✅ Activate & Go to Garage'}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}

export default function ClaimStickerPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#FFFDF2] flex items-center justify-center p-4">
          <div className="bg-white border-2 border-neutral-950 px-6 py-4 rounded-2xl shadow-[4px_4px_0px_#0a0a0a] font-black text-neutral-950">
            Loading Sticker...
          </div>
        </main>
      }
    >
      <ClaimStickerContent />
    </Suspense>
  );
}