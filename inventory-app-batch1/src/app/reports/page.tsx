import ComingSoon from '@/components/ComingSoon';
import { requireEmployee } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export default async function ReportsPage() {
  await requireEmployee();
  return <ComingSoon title="Previous Reports" batch="Batch 4" />;
}
