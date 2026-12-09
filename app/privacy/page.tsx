// app/privacy/page.tsx
import Link from 'next/link';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Privacy Policy — WHO PARK',
  description: 'Privacy Policy and Data Safety disclosures for WHO PARK.',
};

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-[#FFFDF2] text-neutral-950 py-10 px-4 sm:px-6 lg:px-8 selection:bg-yellow-300">
      <div className="max-w-3xl mx-auto bg-white border-2 border-neutral-950 rounded-3xl p-6 sm:p-10 shadow-[6px_6px_0px_#0a0a0a]">
        <div className="flex items-center justify-between gap-3 pb-6 border-b-2 border-neutral-200">
          <Link href="/" className="flex items-center gap-2.5">
            <img
              src="/icon-192.png"
              alt="WHO PARK"
              className="w-9 h-9 rounded-xl border-2 border-neutral-950 object-cover"
            />
            <span className="font-black text-lg tracking-tight">
              WHO<span className="text-yellow-500">PARK</span>
            </span>
          </Link>
          <span className="text-xs font-bold text-neutral-500">
            Last Updated: December 2026
          </span>
        </div>

        <h1 className="text-2xl sm:text-3xl font-black mt-6 mb-2">Privacy Policy</h1>
        <p className="text-xs sm:text-sm text-neutral-600 font-medium leading-relaxed">
          WHO PARK (&ldquo;we,&rdquo; &ldquo;our,&rdquo; or &ldquo;us&rdquo;) operates the WHO PARK mobile application and website (<strong>whopark.in</strong>). This Privacy Policy explains how we collect, use, protect, and delete your information when you use our private QR vehicle alert and anonymous calling service.
        </p>

        <div className="mt-6 space-y-6 text-sm text-neutral-800 leading-relaxed">
          <section>
            <h2 className="text-base font-black text-neutral-950 mb-1.5">
              1. Information We Collect
            </h2>
            <ul className="list-disc pl-5 space-y-1.5 text-neutral-700">
              <li>
                <strong>Account &amp; Profile Details:</strong> Email address, display name, and optional mobile number collected via Google / Firebase Authentication when you register or receive shared family sticker access.
              </li>
              <li>
                <strong>Vehicle &amp; QR Sticker Information:</strong> Vehicle license plate numbers, make/model descriptions, optional emergency contact notes, and unique QR sticker identifiers. Your personal phone number and email address are never shown publicly when someone scans your sticker.
              </li>
              <li>
                <strong>Device &amp; Push Notification Tokens:</strong> Firebase Cloud Messaging (FCM) and Web Push subscription tokens used strictly to deliver real-time parking alerts and incoming call notifications to your device.
              </li>
              <li>
                <strong>Anti-Spam &amp; Security Logs:</strong> Temporary hashed IP/device identifiers and alert timestamps (automatically purged after 24 hours) to enforce rate limits and prevent QR sticker abuse.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-base font-black text-neutral-950 mb-1.5">
              2. Device Permissions (Camera &amp; Microphone)
            </h2>
            <ul className="list-disc pl-5 space-y-1.5 text-neutral-700">
              <li>
                <strong>Camera Permission:</strong> Used solely on-device to scan WHO PARK QR stickers. We do not capture, store, or upload photos or video streams to our servers.
              </li>
              <li>
                <strong>Microphone Permission:</strong> Used solely when you initiate or answer a live anonymous WebRTC voice call regarding a parked vehicle. Voice calls are peer-to-peer encrypted, limited to 3 minutes, and never recorded or stored.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-base font-black text-neutral-950 mb-1.5">
              3. Third-Party Service Providers
            </h2>
            <p className="text-neutral-700">
              We share only the minimum data necessary with trusted infrastructure providers to run WHO PARK:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-neutral-700 mt-1.5">
              <li>
                <strong>Google Firebase:</strong> Authentication and push notification delivery.
              </li>
              <li>
                <strong>Razorpay:</strong> Secure payment processing for annual vehicle sticker plans. We do not store card, UPI, or bank credentials on our servers.
              </li>
              <li>
                <strong>Neon / Vercel Cloud Infrastructure:</strong> Encrypted hosting and database storage over HTTPS/TLS.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-base font-black text-neutral-950 mb-1.5">
              4. Data Retention &amp; Account Deletion
            </h2>
            <p className="text-neutral-700">
              Alert logs automatically expire after 24 hours and call session metadata expires after 1 hour. You may permanently delete your account, vehicles, QR stickers, shared driver links, and push tokens at any time from your in-app Dashboard (<em>Account &amp; Data Management &rarr; Delete Account</em>) or via our public deletion page at{' '}
              <Link href="/delete-account" className="underline font-bold text-neutral-950">
                whopark.in/delete-account
              </Link>
              .
            </p>
          </section>

          <section>
            <h2 className="text-base font-black text-neutral-950 mb-1.5">
              5. Contact Us
            </h2>
            <p className="text-neutral-700">
              For privacy questions, data requests, or support, contact us at{' '}
              <a
                href="mailto:support@whopark.in"
                className="underline font-bold text-neutral-950"
              >
               whoparkindia@gmail.com
              </a>
              .
            </p>
          </section>
        </div>

        <div className="mt-8 pt-5 border-t-2 border-neutral-200 flex items-center justify-between text-xs font-bold">
          <Link href="/terms" className="underline hover:text-yellow-600">
            Read Terms of Service &rarr;
          </Link>
          <Link
            href="/"
            className="bg-yellow-400 hover:bg-yellow-300 px-4 py-2 rounded-xl border-2 border-neutral-950 shadow-[2px_2px_0px_#0a0a0a]"
          >
            Back to Home
          </Link>
        </div>
      </div>
    </main>
  );
}