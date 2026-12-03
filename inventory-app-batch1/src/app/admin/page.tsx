import ComingSoon from '@/components/ComingSoon';
import { requireAdmin } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  await requireAdmin();
  return <ComingSoon title="Admin Panel" batch="Batch 5" />;
}
