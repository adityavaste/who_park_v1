// app/delete-account/page.tsx
'use client';

import { useState } from 'react';
import Link from 'next/link';

type DeletionStatus = 'IDLE' | 'LOADING' | 'DONE' | 'UNAUTH' | 'ERROR';

export default function DeleteAccountPublicPage() {
  const [confirmText, setConfirmText] = useState('');
  const [status, setStatus] = useState<DeletionStatus>('IDLE');
  const [errorMsg, setErrorMsg] = useState('');

  async function handleDelete() {
    if (confirmText.trim().toUpperCase() !== 'DELETE') return;
    setStatus('LOADING');
    setErrorMsg('');

    try {
      const token =
        globalThis.window === undefined ? null : localStorage.getItem('whopark_token');

      const res = await fetch('/api/auth/delete-account', {
        method: 'DELETE',
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      if (res.status === 401) {
        setStatus('UNAUTH');
        return;
      }

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not delete account');
        setStatus('ERROR');
        return;
      }

      if (globalThis.window !== undefined) {
        localStorage.removeItem('whopark_token');
      }
      setStatus('DONE');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error');
      setStatus('ERROR');
    }
  }

  return (
    <main className="min-h-screen bg-[#FFFDF2] text-neutral-950 py-12 px-4 flex items-center justify-center">
      <div className="max-w-lg w-full bg-white border-2 border-neutral-950 rounded-3xl p-6 sm:p-8 shadow-[6px_6px_0px_#0a0a0a]">
        <div className="flex items-center gap-2.5 mb-5">
          <div className="w-9 h-9 rounded-xl bg-yellow-400 border-2 border-neutral-950 flex items-center justify-center font-black">
            W
          </div>
          <span className="font-black text-lg">WHO PARK — Account &amp; Data Deletion</span>
        </div>

        {status === 'DONE' ? (
          <div className="bg-emerald-50 border-2 border-emerald-700 rounded-2xl p-4 text-sm font-bold text-emerald-900">
            Your WHO PARK account, registered vehicles, QR stickers, and push notification tokens have been permanently deleted.
          </div>
        ) : (
          <>
            <p className="text-sm text-neutral-700 font-medium leading-relaxed">
              Deleting your WHO PARK account permanently removes your profile, registered vehicle plate numbers, QR stickers, shared driver access, and push notification subscriptions. This action cannot be undone.
            </p>

            {status === 'UNAUTH' && (
              <div className="mt-4 bg-yellow-100 border-2 border-neutral-950 rounded-2xl p-4 text-xs font-bold">
                Please{' '}
                <Link href="/login" className="underline text-neutral-950">
                  sign in to your account first
                </Link>{' '}
                to verify ownership, then return to this page to complete deletion.
              </div>
            )}

            {status === 'ERROR' && (
              <div className="mt-4 bg-rose-50 border-2 border-rose-600 rounded-2xl p-3 text-xs font-bold text-rose-700">
                {errorMsg}
              </div>
            )}

            <div className="mt-5">
              <label
                htmlFor="public-delete-confirm"
                className="block text-xs font-bold text-neutral-700 mb-1.5"
              >
                Type <span className="font-mono font-black">DELETE</span> to permanently delete your account:
              </label>
              <input
                id="public-delete-confirm"
                type="text"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                placeholder="DELETE"
                className="w-full border-2 border-neutral-950 rounded-xl px-3.5 py-2.5 text-sm font-mono font-black focus:outline-none focus:bg-yellow-50"
              />
            </div>

            <div className="mt-5 flex items-center gap-3">
              <Link
                href="/dashboard"
                className="flex-1 text-center bg-white hover:bg-neutral-100 border-2 border-neutral-950 font-bold text-xs py-3 rounded-xl"
              >
                Cancel
              </Link>
              <button
                type="button"
                disabled={confirmText.trim().toUpperCase() !== 'DELETE' || status === 'LOADING'}
                onClick={handleDelete}
                className="flex-1 bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white font-black text-xs py-3 rounded-xl border-2 border-neutral-950 shadow-[3px_3px_0px_#0a0a0a] transition"
              >
                {status === 'LOADING' ? 'Deleting...' : 'Delete My Account'}
              </button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}