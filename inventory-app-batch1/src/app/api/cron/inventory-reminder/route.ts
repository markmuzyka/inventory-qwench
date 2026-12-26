import { NextResponse, type NextRequest } from 'next/server';
import { isCronCall, runReminders } from '@/lib/reminders';

export const dynamic = 'force-dynamic';

// Called every 5 minutes by the database (db/migrations/008_telegram_reminders.sql).
// Nobody is signed in here, so the call must carry the database's secret.
export async function POST(request: NextRequest) {
  try {
    if (!(await isCronCall(request.headers.get('authorization')))) {
      return NextResponse.json({ error: 'Not allowed' }, { status: 401 });
    }
    return NextResponse.json({ ok: true, sent: await runReminders() });
  } catch (error) {
    console.error('Reminder check failed:', error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
