import ComingSoon from '@/components/ComingSoon';
import { requireEmployee } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export default async function OrdersPage() {
  await requireEmployee();
  return <ComingSoon title="Order Summary" batch="Batch 3" />;
}
