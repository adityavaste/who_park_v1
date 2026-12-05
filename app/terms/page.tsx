// app/terms/page.tsx
import Link from 'next/link';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Terms of Service — WHO PARK',
  description: 'Terms and Conditions for using WHO PARK QR vehicle alerts and calling.',
};

export default function TermsOfServicePage() {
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

        <h1 className="text-2xl sm:text-3xl font-black mt-6 mb-2">Terms of Service</h1>
        <p className="text-xs sm:text-sm text-neutral-600 font-medium leading-relaxed">
          By creating an account, generating a QR sticker, or scanning a WHO PARK QR code, you agree to these Terms of Service.
        </p>

        <div className="mt-6 space-y-6 text-sm text-neutral-800 leading-relaxed">
          <section>
            <h2 className="text-base font-black text-neutral-950 mb-1.5">
              1. Service Purpose
            </h2>
            <p className="text-neutral-700">
              WHO PARK provides privacy-preserving QR vehicle stickers that allow bystanders, security guards, or fellow motorists to alert a vehicle owner or designated family driver about parking obstructions, open lights/windows, or emergencies without exposing personal phone numbers.
            </p>
          </section>

          <section>
            <h2 className="text-base font-black text-neutral-950 mb-1.5">
              2. Account &amp; Vehicle Responsibility
            </h2>
            <ul className="list-disc pl-5 space-y-1.5 text-neutral-700">
              <li>
                You must only register vehicles that you own or are legally authorized to manage.
              </li>
              <li>
                When assigning a family member&rsquo;s email to a vehicle sticker, you confirm you have their consent to receive alerts and calls for that vehicle.
              </li>
              <li>
                You are responsible for maintaining active internet connectivity and device notification permissions to receive real-time alerts.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-base font-black text-neutral-950 mb-1.5">
              3. Acceptable Use &amp; Anti-Harassment Policy
            </h2>
            <p className="text-neutral-700">
              Abuse, spam alerts, prank calls, abusive language during anonymous calls, or automated scanning of WHO PARK QR codes is strictly prohibited. We enforce daily call and alert rate limits and reserve the right to block abusive devices or terminate violating accounts without notice.
            </p>
          </section>

          <section>
            <h2 className="text-base font-black text-neutral-950 mb-1.5">
              4. Subscription Plans &amp; Renewals
            </h2>
            <p className="text-neutral-700">
              WHO PARK plans are valid for 1 year from activation and determine how many active vehicle stickers you may register. If a plan expires, existing stickers remain linked to your account and resume full alert functionality upon renewal without needing to reprint your windshield sticker.
            </p>
          </section>

          <section>
            <h2 className="text-base font-black text-neutral-950 mb-1.5">
              5. Limitation of Liability
            </h2>
            <p className="text-neutral-700">
              WHO PARK is a communication aid and does not replace emergency services (police, fire, ambulance) or guarantee prevention of towing, fines, or vehicle damage. In life-safety emergencies, always contact local authorities directly.
            </p>
          </section>

          <section>
            <h2 className="text-base font-black text-neutral-950 mb-1.5">
              6. Contact
            </h2>
            <p className="text-neutral-700">
              Questions regarding these terms may be sent to{' '}
              <a
                href="mailto:whoparkindia@gmail.com"
                className="underline font-bold text-neutral-950"
              >
                whoparkindia@gmail.com
              </a>
              .
            </p>
          </section>
        </div>

        <div className="mt-8 pt-5 border-t-2 border-neutral-200 flex items-center justify-between text-xs font-bold">
          <Link href="/privacy" className="underline hover:text-yellow-600">
            &larr; Read Privacy Policy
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