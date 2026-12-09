// app/v/[slug]/page.tsx
'use client';

import {
  enableCellphoneEarpiece,
  enableLoudspeaker,
  resetCallAudioRoute,
} from '@/lib/audioRoute';
import { Suspense, useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { createCallerConnection } from '@/lib/webrtcCall';
import PostAlertGrowthCard from '@/components/PostAlertGrowthCard';

type VehicleData = {
  plateNumber?: string | null;
  makeModel: string | null;
};

type CallerCallState = 'IDLE' | 'RINGING' | 'CONNECTED';

const MAX_CALLS_PER_DAY = 3;
const MAX_CALL_DURATION_SECONDS = 180; // 3 minutes

function getTodayIstKey() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function getOrCreateDeviceId() {
  if (globalThis.window === undefined) return '';
  let id = localStorage.getItem('whopark_device_id');
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem('whopark_device_id', id);
  }
  return id;
}

function formatCountdown(totalSecs: number) {
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

function getVehicleDisplayTitle(vehicle: VehicleData | null, slug: string): string {
  const label = vehicle?.makeModel?.trim();
  if (label) return label;
  return slug ? `Smart Tag #${slug.toUpperCase()}` : 'Parked Vehicle Owner';
}

function ScannerContent() {
  const params = useParams();
  const slug = params?.slug as string;

  const [vehicle, setVehicle] = useState<VehicleData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [alertSuccess, setAlertSuccess] = useState<string | null>(null);

  // Live owner reply tracking
  const [activeAlertId, setActiveAlertId] = useState<string | null>(null);
  const [ownerReply, setOwnerReply] = useState<string | null>(null);

  // Cooldown & daily ping limit states
  const [cooldownSeconds, setCooldownSeconds] = useState<number>(0);
  const [dailyBlocked, setDailyBlocked] = useState<boolean>(false);
  const [remainingToday, setRemainingToday] = useState<number | null>(null);

  // Daily 3-Call Limit & 3-Minute Max Duration States
  const [callsUsedToday, setCallsUsedToday] = useState<number>(0);
  const [callLockedToday, setCallLockedToday] = useState<boolean>(false);
  const [callNotice, setCallNotice] = useState<string | null>(null);

  // Anonymous WebRTC Call states & refs
  const [callState, setCallState] = useState<CallerCallState>('IDLE');
  const [activeCallId, setActiveCallId] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  function cleanupCallAudio() {
    resetCallAudioRoute();
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    setCallState('IDLE');
    setActiveCallId(null);
    setIsMuted(false);
    setSpeakerOn(false);
    setCallSeconds(0);
  }

  // Load today's call usage for this specific QR (local + backend sync)
  useEffect(() => {
    if (!slug) return;
    const todayKey = getTodayIstKey();
    const storageKey = `whopark_calls_${slug}_${todayKey}`;
    const localCount = Number(localStorage.getItem(storageKey) || '0');

    if (localCount >= MAX_CALLS_PER_DAY) {
      setCallsUsedToday(MAX_CALLS_PER_DAY);
      setCallLockedToday(true);
    } else {
      setCallsUsedToday(localCount);
    }

    const deviceId = getOrCreateDeviceId();
    fetch(
      `/api/call/status?tagSlug=${encodeURIComponent(slug)}&deviceId=${encodeURIComponent(deviceId)}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data.usedCalls === 'number') {
          const syncedUsed = Math.max(localCount, data.usedCalls);
          setCallsUsedToday(syncedUsed);
          localStorage.setItem(storageKey, String(syncedUsed));
          if (syncedUsed >= MAX_CALLS_PER_DAY || data.locked) {
            setCallLockedToday(true);
          }
        }
      })
      .catch(() => {});
  }, [slug]);

  async function handleStartAnonymousCall() {
    if (callLockedToday || callsUsedToday >= MAX_CALLS_PER_DAY) {
      setCallLockedToday(true);
      setError('Daily call limit reached (3/3 calls used today for this sticker).');
      return;
    }

    setError(null);
    setCallNotice(null);

    try {
      const deviceId = getOrCreateDeviceId();

      // 1. Check & reserve daily call slot on backend (3 calls/day per QR)
      const guardRes = await fetch('/api/call/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tagSlug: slug, deviceId }),
      });

      if (guardRes.status === 429) {
        const guardData = await guardRes.json().catch(() => ({}));
        setCallsUsedToday(MAX_CALLS_PER_DAY);
        setCallLockedToday(true);
        localStorage.setItem(
          `whopark_calls_${slug}_${getTodayIstKey()}`,
          String(MAX_CALLS_PER_DAY)
        );
        throw new Error(guardData.error || 'Daily call limit reached (3/3 calls today).');
      }

      setCallState('RINGING');
      await enableCellphoneEarpiece();
      setSpeakerOn(false);

      const { pc, localStream, offerSdp } = await createCallerConnection((remoteStream) => {
        if (remoteAudioRef.current) {
          remoteAudioRef.current.srcObject = remoteStream;
          remoteAudioRef.current.play().catch(() => {});
        }
      });

      pcRef.current = pc;
      localStreamRef.current = localStream;

      const res = await fetch('/api/calls', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, offerSdp, deviceId }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (data.locked || res.status === 429) {
          setCallsUsedToday(MAX_CALLS_PER_DAY);
          setCallLockedToday(true);
        }
        throw new Error(data.error || 'Could not start call');
      }

      // Increment today's call count
      const todayKey = getTodayIstKey();
      const storageKey = `whopark_calls_${slug}_${todayKey}`;
      const nextCount = Math.min(MAX_CALLS_PER_DAY, callsUsedToday + 1);
      setCallsUsedToday(nextCount);
      localStorage.setItem(storageKey, String(nextCount));
      if (nextCount >= MAX_CALLS_PER_DAY) {
        setCallLockedToday(true);
      }

      setActiveCallId(data.callId);
    } catch (err: unknown) {
      cleanupCallAudio();
      const isDenied = err instanceof Error && err.name === 'NotAllowedError';
      const fallbackMsg = err instanceof Error ? err.message : 'Call failed';
      setError(
        isDenied
          ? 'Microphone permission is required to make an anonymous voice call.'
          : fallbackMsg
      );
    }
  }

  async function handleEndCall(reasonNotice?: string) {
    const idToEnd = activeCallId;
    cleanupCallAudio();
    if (reasonNotice) {
      setCallNotice(reasonNotice);
    }
    if (idToEnd) {
      await fetch(`/api/calls/${idToEnd}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'ENDED' }),
      }).catch(() => {});
    }
  }

  function toggleMute() {
    if (!localStreamRef.current) return;
    const nextMute = !isMuted;
    localStreamRef.current.getAudioTracks().forEach((t) => {
      t.enabled = !nextMute;
    });
    setIsMuted(nextMute);
  }

  async function toggleSpeakerMode() {
    if (speakerOn) {
      await enableCellphoneEarpiece();
      setSpeakerOn(false);
    } else {
      await enableLoudspeaker();
      setSpeakerOn(true);
    }
  }

  // Poll for owner's WebRTC answer while RINGING or CONNECTED
  useEffect(() => {
    if (!activeCallId || callState === 'IDLE') return;

    const poll = setInterval(async () => {
      try {
        const res = await fetch(`/api/calls/${activeCallId}?t=${Date.now()}`, {
          cache: 'no-store',
        });
        const data = await res.json();

        if (data.status === 'ENDED') {
          cleanupCallAudio();
          return;
        }

        if (
          data.status === 'CONNECTED' &&
          data.answerSdp &&
          callState === 'RINGING' &&
          pcRef.current
        ) {
          await pcRef.current.setRemoteDescription(new RTCSessionDescription(data.answerSdp));
          await enableCellphoneEarpiece();
          setSpeakerOn(false);
          setCallState('CONNECTED');
        }
      } catch {}
    }, 1500);

    return () => clearInterval(poll);
  }, [activeCallId, callState]);

  // Strict 3-Minute (180s) Max Call Duration Timer
  useEffect(() => {
    if (callState !== 'CONNECTED') return;

    const timer = setInterval(() => {
      setCallSeconds((prev) => {
        if (prev + 1 >= MAX_CALL_DURATION_SECONDS) {
          clearInterval(timer);
          handleEndCall('⏱️ Call ended automatically after the 3-minute maximum limit.');
          return MAX_CALL_DURATION_SECONDS;
        }
        return prev + 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [callState, activeCallId]);

  useEffect(() => {
    return () => cleanupCallAudio();
  }, []);

  // Poll for the car owner's quick reply once an alert has been sent (uncached)
  useEffect(() => {
    if (!activeAlertId || ownerReply) return;

    const checkReply = async () => {
      try {
        const res = await fetch(`/api/alerts/status/${activeAlertId}?t=${Date.now()}`, {
          cache: 'no-store',
        });
        const data = await res.json();
        if (data.success && data.ownerReply) {
          setOwnerReply(data.ownerReply);
        }
      } catch {}
    };

    checkReply();
    const replyPoll = setInterval(checkReply, 2500);

    return () => clearInterval(replyPoll);
  }, [activeAlertId, ownerReply]);

  // Restore any active cooldown & activeAlertId from localStorage on page reload
  useEffect(() => {
    if (!slug) return;
    const savedUntil = localStorage.getItem(`honksafe_cooldown_${slug}`);
    if (savedUntil) {
      const diff = Math.ceil((Number(savedUntil) - Date.now()) / 1000);
      if (diff > 0) {
        setCooldownSeconds(diff);
      } else {
        localStorage.removeItem(`honksafe_cooldown_${slug}`);
      }
    }

    const savedAlertId = localStorage.getItem(`honksafe_last_alert_${slug}`);
    if (savedAlertId) {
      setActiveAlertId(savedAlertId);
    }
  }, [slug]);

  // Live 1-second cooldown countdown ticker
  useEffect(() => {
    if (cooldownSeconds <= 0) return;

    const timer = setInterval(() => {
      setCooldownSeconds((prev) => {
        if (prev <= 1) {
          localStorage.removeItem(`honksafe_cooldown_${slug}`);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [cooldownSeconds, slug]);

  // Fetch vehicle with 8s timeout so it never hangs
  useEffect(() => {
    if (!slug) {
      setError('Invalid or missing sticker link.');
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    async function fetchVehicle() {
      try {
        const res = await fetch(`/api/resolve/${encodeURIComponent(slug)}?t=${Date.now()}`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || 'Sticker not found!');
        }
        const data = await res.json();
        if (data.unclaimed) {
          globalThis.location.replace(`/claim/${slug}`);
          return;
        }
        if (!data.vehicle) {
          throw new Error('Sticker details could not be loaded.');
        }
        setVehicle(data.vehicle);
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') {
          setError('Network timed out while finding sticker. Please check your connection and try again.');
        } else {
          setError(err instanceof Error ? err.message : 'Could not load sticker details.');
        }
      } finally {
        clearTimeout(timeoutId);
        setLoading(false);
      }
    }

    fetchVehicle();

    return () => {
      clearTimeout(timeoutId);
      controller.abort();
    };
  }, [slug]);

  async function handleSendAlert(alertType: string, label: string) {
    if (cooldownSeconds > 0 || dailyBlocked) return;

    setSending(true);
    setAlertSuccess(null);
    setError(null);

    try {
      const res = await fetch('/api/alerts/trigger', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, alertType }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (data.retryAfterSeconds) {
          setCooldownSeconds(data.retryAfterSeconds);
          localStorage.setItem(
            `honksafe_cooldown_${slug}`,
            String(Date.now() + data.retryAfterSeconds * 1000)
          );
        }
        if (data.dailyLimitReached) {
          setDailyBlocked(true);
        }
        throw new Error(data.error || 'Could not send alert.');
      }

      const waitSecs = data.cooldownSeconds || 300;
      setCooldownSeconds(waitSecs);
      localStorage.setItem(
        `honksafe_cooldown_${slug}`,
        String(Date.now() + waitSecs * 1000)
      );

      if (data.alertId) {
        setActiveAlertId(data.alertId);
        setOwnerReply(null);
        localStorage.setItem(`honksafe_last_alert_${slug}`, data.alertId);
      }

      if (typeof data.remainingDailyPings === 'number') {
        setRemainingToday(data.remainingDailyPings);
      }

      setAlertSuccess(`"${label}" alert delivered to the driver!`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not send alert.');
    } finally {
      setSending(false);
    }
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-[#FFFDF2] flex items-center justify-center p-4">
        <div className="bg-white border-2 border-neutral-950 px-6 py-4 rounded-2xl shadow-[4px_4px_0px_#0a0a0a] flex items-center gap-3">
          <span className="w-3 h-3 rounded-full bg-yellow-400 animate-ping" />
          <span className="font-black text-base text-neutral-950">Finding Vehicle...</span>
        </div>
      </main>
    );
  }

  if (error && !vehicle) {
    return (
      <main className="min-h-screen bg-[#FFFDF2] flex flex-col items-center justify-center p-4 text-neutral-950">
        <div className="max-w-sm w-full bg-white border-2 border-neutral-950 p-6 rounded-3xl shadow-[6px_6px_0px_#0a0a0a] text-center">
          <div className="w-12 h-12 rounded-2xl bg-rose-100 border-2 border-rose-600 flex items-center justify-center text-2xl mx-auto mb-3">
            ⚠️
          </div>
          <h2 className="text-xl font-black text-neutral-950">Sticker Not Available</h2>
          <p className="text-neutral-700 font-semibold text-xs mt-2 bg-amber-50 border border-neutral-950 p-3 rounded-xl">
            {error}
          </p>
          <div className="mt-5 flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => globalThis.location.reload()}
              className="flex-1 bg-neutral-950 text-yellow-400 font-bold text-xs px-4 py-3 rounded-xl transition"
            >
              Retry
            </button>
            <Link
              href="/"
              className="flex-1 bg-yellow-400 hover:bg-yellow-300 text-neutral-950 font-black text-xs px-4 py-3 rounded-xl border-2 border-neutral-950 shadow-[3px_3px_0px_#0a0a0a]"
            >
              Go Home
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const isLocked = sending || cooldownSeconds > 0 || dailyBlocked;
  const remainingCallsToday = Math.max(0, MAX_CALLS_PER_DAY - callsUsedToday);
  const remainingCallSeconds = Math.max(0, MAX_CALL_DURATION_SECONDS - callSeconds);
  const vehicleTitle = getVehicleDisplayTitle(vehicle, slug);

  return (
    <main className="min-h-screen bg-[#FFFDF2] text-neutral-950 py-5 px-4 flex flex-col justify-between max-w-md mx-auto selection:bg-yellow-300">
      <div>
        {/* Hidden Remote Audio Element */}
        <audio ref={remoteAudioRef} autoPlay>
          <track kind="captions" />
        </audio>

        {/* Top Brand Navigation Bar */}
        <nav className="flex items-center justify-between bg-white border-2 border-neutral-950 px-3.5 py-2.5 rounded-2xl shadow-[4px_4px_0px_#0a0a0a] mb-5">
          <Link href="/" className="flex items-center gap-2">
            <img
              src="/icon-192.png"
              alt="WHO PARK"
              className="w-8 h-8 rounded-xl border-2 border-neutral-950 object-cover"
            />
            <span className="font-black text-base tracking-tight">
              WHO<span className="text-yellow-500">PARK</span>
            </span>
          </Link>
          <span className="inline-flex items-center gap-1.5 bg-yellow-300 text-neutral-950 border border-neutral-950 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
            <span>100% Private</span>
          </span>
        </nav>

        {/* Verified Vehicle Sticker Card (Plate-Free Privacy Mode) */}
        <section className="bg-white rounded-3xl border-2 border-neutral-950 p-5 shadow-[6px_6px_0px_#0a0a0a] mb-5">
          <div className="flex items-center justify-between mb-3">
            <span className="bg-neutral-950 text-yellow-400 text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider">
              Verified Smart Tag
            </span>
            <span className="font-mono text-[11px] font-bold text-neutral-500">
              /{slug}
            </span>
          </div>

          <div className="bg-[#FFFDF2] border-2 border-neutral-950 rounded-2xl p-4 flex items-center justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-neutral-950 tracking-tight leading-tight">
                {vehicleTitle}
              </h1>
              <p className="text-xs font-mono font-bold text-neutral-600 mt-1">
                Tag ID: #{slug.toUpperCase()}
              </p>
            </div>
            <span className="w-11 h-11 rounded-xl bg-yellow-300 border-2 border-neutral-950 flex items-center justify-center text-2xl shrink-0">
              🚘
            </span>
          </div>

          <p className="text-[11px] font-medium text-neutral-500 mt-3 text-center">
            Owner&apos;s identity and phone number are hidden. Choose an instant alert or call below.
          </p>
        </section>

        {/* Live Owner Quick Reply Banner */}
        {ownerReply && (
          <div className="bg-emerald-100 border-2 border-neutral-950 text-neutral-950 p-4 rounded-2xl mb-4 shadow-[4px_4px_0px_#0a0a0a] flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-emerald-400 border-2 border-neutral-950 flex items-center justify-center text-xl shrink-0">
              💬
            </span>
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-emerald-900">
                Driver Replied Just Now
              </p>
              <p className="text-sm font-black mt-0.5">&ldquo;{ownerReply}&rdquo;</p>
            </div>
          </div>
        )}

        {/* Waiting for Owner Reply Status */}
        {activeAlertId && !ownerReply && (
          <div className="bg-white border-2 border-neutral-950 text-neutral-950 px-4 py-3 rounded-2xl text-xs font-bold mb-4 shadow-[3px_3px_0px_#0a0a0a] flex items-center justify-center gap-2.5">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
            <span>Alert ringing on driver&apos;s phone • Waiting for reply...</span>
          </div>
        )}

        {/* Cooldown Timer Banner */}
        {cooldownSeconds > 0 && !dailyBlocked && (
          <div className="bg-yellow-300 border-2 border-neutral-950 text-neutral-950 p-4 rounded-2xl mb-4 shadow-[4px_4px_0px_#0a0a0a] text-center">
            <p className="text-[11px] font-black uppercase tracking-wider">
              ⏳ Anti-Spam Cooldown Active
            </p>
            <p className="text-2xl font-black font-mono mt-0.5">
              {formatCountdown(cooldownSeconds)}
            </p>
            <p className="text-[11px] font-semibold text-neutral-800 mt-1">
              Next alert unlocks when timer finishes
              {remainingToday === null ? '' : ` • ${remainingToday}/10 pings left today`}
            </p>
          </div>
        )}

        {/* Daily Limit Banner */}
        {dailyBlocked && (
          <div className="bg-rose-100 border-2 border-rose-600 text-rose-900 p-4 rounded-2xl mb-4 text-center">
            <p className="text-xs font-black uppercase">🚫 Daily Alert Limit Reached (10/10)</p>
            <p className="text-xs font-medium mt-1">
              Maximum 10 alerts allowed per 24 hours to prevent spam.
            </p>
          </div>
        )}

        {/* Call Notice (e.g., 3-min cutoff reached) */}
        {callNotice && (
          <div className="bg-amber-100 border-2 border-neutral-950 text-neutral-950 p-3.5 rounded-2xl text-xs font-bold mb-4 shadow-[3px_3px_0px_#0a0a0a] text-center">
            {callNotice}
          </div>
        )}

        {/* Success / Error Alerts */}
        {alertSuccess && (
          <div className="bg-white border-2 border-neutral-950 text-neutral-950 p-3.5 rounded-2xl text-xs font-bold mb-4 shadow-[4px_4px_0px_#16a34a] flex items-center gap-3">
            <span className="w-8 h-8 rounded-xl bg-emerald-400 border border-neutral-950 flex items-center justify-center text-base shrink-0">
              ✅
            </span>
            <div>{alertSuccess}</div>
          </div>
        )}

        {error && !cooldownSeconds && !dailyBlocked && (
          <div className="bg-rose-50 border-2 border-rose-600 text-rose-800 p-3.5 rounded-2xl text-xs font-bold mb-4 flex items-center gap-3">
            <span className="text-lg shrink-0">⚠️</span>
            <div>{error}</div>
          </div>
        )}

        {/* Primary Action: Anonymous Voice Call */}
        <div className="mb-4">
          <button
            type="button"
            onClick={handleStartAnonymousCall}
            disabled={callState !== 'IDLE' || callLockedToday}
            className="w-full bg-neutral-950 hover:bg-neutral-800 active:translate-y-0.5 text-yellow-400 font-black text-sm py-4 px-4 rounded-2xl border-2 border-neutral-950 shadow-[4px_4px_0px_#facc15] transition flex items-center justify-between disabled:bg-neutral-200 disabled:text-neutral-500 disabled:border-neutral-400 disabled:shadow-none disabled:cursor-not-allowed"
          >
            <span className="flex items-center gap-3">
              <span className="w-9 h-9 rounded-xl bg-yellow-400 text-neutral-950 flex items-center justify-center text-lg shrink-0">
                {callLockedToday ? '🔒' : '📞'}
              </span>
              <span className="text-left">
                <span className="block leading-tight">
                  {callLockedToday ? 'Daily Call Limit Used (3/3)' : 'Call Driver Anonymously'}
                </span>
                <span className="block text-[11px] font-semibold text-neutral-300 mt-0.5">
                  {callLockedToday
                    ? 'Resets at 12:00 AM IST'
                    : 'Free internet call • Numbers stay hidden'}
                </span>
              </span>
            </span>

            <span className="text-[11px] font-mono font-black bg-yellow-400 text-neutral-950 px-2.5 py-1 rounded-full shrink-0">
              {callLockedToday ? 'LOCKED' : `${remainingCallsToday}/3 LEFT`}
            </span>
          </button>
        </div>

        {/* Instant Alert Reason Cards */}
        <div className="space-y-2.5">
          <p className="text-[11px] font-black uppercase tracking-wider text-neutral-500 px-1">
            Or send an instant ring alert
          </p>

          <button
            type="button"
            onClick={() => handleSendAlert('OBSTRUCTION', 'Car is blocking my way')}
            disabled={isLocked}
            className="w-full bg-yellow-400 hover:bg-yellow-300 active:translate-y-0.5 text-neutral-950 font-black text-sm py-3.5 px-4 rounded-2xl border-2 border-neutral-950 shadow-[4px_4px_0px_#0a0a0a] transition flex items-center justify-between disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <span className="flex items-center gap-3 text-left">
              <span className="w-9 h-9 rounded-xl bg-white border border-neutral-950 flex items-center justify-center text-lg shrink-0">
                🚗
              </span>
              <span>
                <span className="block leading-tight">Vehicle is Blocking Path</span>
                <span className="block text-[11px] font-semibold text-neutral-700 mt-0.5">
                  Ask driver to move their vehicle
                </span>
              </span>
            </span>
            <span className="text-base font-black">→</span>
          </button>

          <button
            type="button"
            onClick={() => handleSendAlert('HEADLIGHTS', 'Lights or windows open')}
            disabled={isLocked}
            className="w-full bg-white hover:bg-yellow-50 active:translate-y-0.5 text-neutral-950 font-black text-sm py-3.5 px-4 rounded-2xl border-2 border-neutral-950 shadow-[4px_4px_0px_#0a0a0a] transition flex items-center justify-between disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <span className="flex items-center gap-3 text-left">
              <span className="w-9 h-9 rounded-xl bg-yellow-100 border border-neutral-950 flex items-center justify-center text-lg shrink-0">
                💡
              </span>
              <span>
                <span className="block leading-tight">Headlights or Window Open</span>
                <span className="block text-[11px] font-semibold text-neutral-500 mt-0.5">
                  Prevent battery drain or theft
                </span>
              </span>
            </span>
            <span className="text-base font-black">→</span>
          </button>

          <button
            type="button"
            onClick={() => handleSendAlert('EMERGENCY', 'Tow / Urgent Emergency')}
            disabled={isLocked}
            className="w-full bg-white hover:bg-rose-50 active:translate-y-0.5 text-neutral-950 font-black text-sm py-3.5 px-4 rounded-2xl border-2 border-neutral-950 shadow-[4px_4px_0px_#0a0a0a] transition flex items-center justify-between disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <span className="flex items-center gap-3 text-left">
              <span className="w-9 h-9 rounded-xl bg-rose-100 border border-rose-600 flex items-center justify-center text-lg shrink-0">
                🚨
              </span>
              <span>
                <span className="block leading-tight text-rose-700">Tow / Urgent Emergency</span>
                <span className="block text-[11px] font-semibold text-neutral-500 mt-0.5">
                  Immediate priority ring alert
                </span>
              </span>
            </span>
            <span className="text-base font-black">→</span>
          </button>
        </div>

        {/* Post-Alert Conversion Card */}
        {(alertSuccess || activeAlertId || callNotice) && (
          <PostAlertGrowthCard apkDownloadUrl="/whopark.apk" />
        )}
      </div>

      {/* Active / Ringing Anonymous Call Modal */}
      {callState !== 'IDLE' && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 border-2 border-neutral-950 shadow-[8px_8px_0px_#facc15] text-center">
            <div className="w-16 h-16 bg-yellow-400 border-2 border-neutral-950 rounded-full flex items-center justify-center text-3xl mx-auto animate-pulse">
              📞
            </div>
            <p className="text-xs font-bold uppercase tracking-wider text-neutral-500 mt-3">
              {callState === 'RINGING' ? 'Ringing Driver...' : '● Private Call Connected'}
            </p>
            <h3 className="text-xl font-black mt-1 text-neutral-950">{vehicleTitle}</h3>

            {callState === 'CONNECTED' ? (
              <div className="mt-2.5">
                <span
                  className={`inline-block px-3 py-1 rounded-full font-mono font-black text-xs border-2 border-neutral-950 ${
                    remainingCallSeconds <= 30
                      ? 'bg-rose-500 text-white animate-pulse'
                      : 'bg-yellow-400 text-neutral-950'
                  }`}
                >
                  ⏱️ {formatCountdown(remainingCallSeconds)} left (3m max)
                </span>
              </div>
            ) : (
              <p className="text-xs font-medium text-neutral-500 mt-1.5">
                Phone numbers stay hidden • {remainingCallsToday}/3 calls left today
              </p>
            )}

            <div className="mt-5 flex items-center gap-2">
              {callState === 'CONNECTED' && (
                <>
                  <button
                    type="button"
                    onClick={toggleMute}
                    className="flex-1 bg-white text-neutral-950 font-bold text-xs py-3.5 rounded-xl border-2 border-neutral-950 shadow-[3px_3px_0px_#0a0a0a]"
                  >
                    {isMuted ? 'Unmute' : 'Mute'}
                  </button>
                  <button
                    type="button"
                    onClick={toggleSpeakerMode}
                    className={`flex-1 font-bold text-xs py-3.5 rounded-xl border-2 border-neutral-950 shadow-[3px_3px_0px_#0a0a0a] ${
                      speakerOn ? 'bg-yellow-400 text-neutral-950' : 'bg-white text-neutral-950'
                    }`}
                  >
                    {speakerOn ? '🔊 Speaker' : '📱 Earpiece'}
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => handleEndCall()}
                className="flex-1 bg-neutral-950 text-white font-bold text-xs py-3.5 rounded-xl"
              >
                {callState === 'RINGING' ? 'Cancel Call' : 'End Call'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="text-center font-medium text-[11px] text-neutral-500 mt-8">
        🛡️ Protected by anti-spam limits (1 ping / 5 mins • Max 3 calls &amp; 10 pings / day)
      </footer>
    </main>
  );
}

export default function ScannerPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#FFFDF2] flex items-center justify-center p-4">
          <div className="bg-white border-2 border-neutral-950 px-6 py-4 rounded-2xl shadow-[4px_4px_0px_#0a0a0a] flex items-center gap-3">
            <span className="w-3 h-3 rounded-full bg-yellow-400 animate-ping" />
            <span className="font-black text-base text-neutral-950">Loading Sticker...</span>
          </div>
        </main>
      }
    >
      <ScannerContent />
    </Suspense>
  );
}