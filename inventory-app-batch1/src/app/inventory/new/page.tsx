import ComingSoon from '@/components/ComingSoon';
import { requireEmployee } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export default async function NewInventoryPage() {
  await requireEmployee();
  return <ComingSoon title="Start Weekly Inventory" batch="Batch 2" />;
}
