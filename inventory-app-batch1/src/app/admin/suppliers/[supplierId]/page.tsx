import { notFound } from 'next/navigation';
import AppHeader from '@/components/AppHeader';
import SupplierForm from '@/components/admin/SupplierForm';
import { requireAdmin } from '@/lib/auth/session';
import { getSupplierById } from '@/lib/adminData';
import { supplierPalette } from '@/lib/supplierColors';
import { isUuid } from '@/lib/validation';

export const dynamic = 'force-dynamic';

export default async function EditSupplierPage({ params }: { params: { supplierId: string } }) {
  await requireAdmin();
  if (!isUuid(params.supplierId)) notFound();
  const supplier = await getSupplierById(params.supplierId);
  if (!supplier) notFound();
  return (
    <>
      <AppHeader title={supplier.name} subtitle="Rules and reminders" backHref="/admin/suppliers" color={supplierPalette(supplier.name).h} />
      <main className="mx-auto max-w-3xl space-y-5 px-5 py-6">
        <SupplierForm
          supplierId={supplier.id}
          usesDeliveryDays={supplier.order_frequency === 'delivery_days'}
          initial={{
            minItems: supplier.min_items,
            cutoffTime: supplier.cutoff_time ? supplier.cutoff_time.slice(0, 5) : '',
            deliveryDays: (supplier.delivery_days ?? []).map(Number),
            dueBeforeWeekday: supplier.due_before_weekday,
            preferredPrepWeekday: supplier.preferred_prep_weekday,
            reminderText: supplier.reminder_text ?? '',
          }}
        />
        <p className="text-sm text-slate-600">New rules are used by the Order Summary right away.</p>
      </main>
    </>
  );
}
