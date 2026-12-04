import Link from 'next/link';
import { SUPPLIER_ORDER, supplierPalette } from '@/lib/supplierColors';

// The thin strip of the six supplier colors, like the printed list.
export function SupplierStrip() {
  return (
    <div className="flex h-1.5 w-full" aria-hidden="true">
      {SUPPLIER_ORDER.map((name) => (
        <div key={name} className="flex-1" style={{ backgroundColor: supplierPalette(name).h }} />
      ))}
    </div>
  );
}

type Props = { title: string; subtitle?: string; backHref?: string; color?: string };

export default function AppHeader({ title, subtitle, backHref, color }: Props) {
  return (
    <header className="text-white" style={{ backgroundColor: color ?? '#1F3864' }}>
      <div className="mx-auto flex max-w-3xl items-center gap-3 px-5 py-4">
        {backHref ? (
          <Link
            href={backHref}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15 text-2xl"
            aria-label="Back"
          >
            ‹
          </Link>
        ) : null}
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold">{title}</h1>
          {subtitle ? <p className="truncate text-sm text-white/80">{subtitle}</p> : null}
        </div>
      </div>
      <SupplierStrip />
    </header>
  );
}
