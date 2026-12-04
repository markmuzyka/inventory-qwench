import AppHeader from '@/components/AppHeader';
import { requireEmployee } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

function Steps({ title, steps }: { title: string; steps: string[] }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-lg font-bold text-navy">{title}</h2>
      <ol className="mt-3 list-decimal space-y-2 pl-6 text-base text-slate-800">
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
    </section>
  );
}

export default async function HelpPage() {
  await requireEmployee();
  return (
    <>
      <AppHeader title="Add to your phone" subtitle="Open the app like a normal app" backHref="/" />
      <main className="mx-auto max-w-3xl space-y-5 px-5 py-6">
        <Steps
          title="iPhone or iPad (Safari)"
          steps={[
            'Open this website in Safari (not inside another app).',
            'Tap the Share button (the square with an arrow).',
            'Scroll down and tap “Add to Home Screen”.',
            'Tap “Add”. The Inventory icon now appears on your home screen.',
          ]}
        />
        <Steps
          title="Android (Chrome)"
          steps={[
            'Open this website in Chrome.',
            'Tap the three dots at the top right.',
            'Tap “Install app” or “Add to Home screen”.',
            'Tap “Install”. The Inventory icon now appears on your home screen.',
          ]}
        />
        <div className="rounded-2xl bg-slate-100 px-5 py-4 text-slate-800">
          <p className="font-bold">Good to know</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-base">
            <li>The app needs an internet connection. It does not work offline.</li>
            <li>You may need to enter the access code again from time to time.</li>
            <li>To save a report as a PDF, open the website in Safari or Chrome instead of the home screen icon.</li>
          </ul>
        </div>
      </main>
    </>
  );
}
