import ComingSoon from '@/components/ComingSoon';
import { requireEmployee } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export default async function InventoryPage() {
  await requireEmployee();
  return <ComingSoon title="Inventory" batch="Batch 2" />;
}
