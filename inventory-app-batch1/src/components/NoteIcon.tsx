// The little "?" button that opens the note field of an item.
// Empty note  -> violet button with a question mark.
// Note exists -> warm amber button with a small check, so it is easy to see
//                at a glance which items have an explanation.
export default function NoteIcon({
  hasNote,
  open,
  label,
  onClick,
}: {
  hasNote: boolean;
  open: boolean;
  label: string;
  onClick: () => void;
}) {
  const colors = hasNote
    ? 'from-amber-300 to-orange-500 shadow-orange-300/70'
    : 'from-indigo-400 to-violet-600 shadow-violet-300/70';
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-expanded={open}
      title={hasNote ? 'Edit the note' : 'Add a note: why this amount?'}
      className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${colors} text-white shadow-md ring-2 ring-white transition active:scale-90 ${
        open ? 'scale-105 ring-4 ring-violet-200' : ''
      }`}
    >
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" aria-hidden="true">
        <path
          d="M9.2 9.2a2.9 2.9 0 1 1 4.6 2.3c-.9.65-1.8 1.2-1.8 2.5"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="12" cy="17.6" r="1.5" fill="currentColor" />
      </svg>
      {hasNote ? (
        <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-[10px] font-black leading-none text-white ring-2 ring-white">
          ✓
        </span>
      ) : null}
    </button>
  );
}
