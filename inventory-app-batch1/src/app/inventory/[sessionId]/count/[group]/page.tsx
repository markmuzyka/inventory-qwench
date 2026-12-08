import { notFound, redirect } from 'next/navigation';
import { isUuid } from '@/lib/validation';

export const dynamic = 'force-dynamic';

// Old address of a category screen. The categories are now part of the main
// inventory page, so this just forwards there.
export default function OldCountPage({ params }: { params: { sessionId: string; group: string } }) {
  if (!isUuid(params.sessionId) || !/^\d{1,4}$/.test(params.group)) notFound();
  redirect(`/inventory/${params.sessionId}?g=${params.group}`);
}
