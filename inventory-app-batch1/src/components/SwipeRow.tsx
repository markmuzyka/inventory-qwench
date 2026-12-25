'use client';

import { useRef, type CSSProperties, type PointerEvent, type ReactNode } from 'react';

type Props = {
  // The number a swipe fills in; null = this item was never counted before.
  lastStock: string | null;
  disabled: boolean;
  style: CSSProperties;
  onSwipe: () => void;
  children: ReactNode;
};

const EDGE_PX = 24; // iPhones use a swipe from the screen edge for "Back"
const START_PX = 10; // smaller movements are just a tap
const TRIGGER_PX = 72; // let go after this distance to fill in the number
const MAX_PX = 112;

// One row of the count. Swiping it from left to right with a finger fills in
// the last count. Scrolling up and down works as usual, and a mouse does
// nothing. The row is moved directly (without React) so it follows the finger.
export default function SwipeRow({ lastStock, disabled, style, onSwipe, children }: Props) {
  const rowRef = useRef<HTMLDivElement | null>(null);
  const hintRef = useRef<HTMLDivElement | null>(null);
  const gesture = useRef<{ id: number; x: number; y: number; swiping: boolean; dx: number } | null>(null);

  function move(dx: number) {
    const row = rowRef.current;
    const hint = hintRef.current;
    if (!row || !hint) return;
    row.style.transition = dx === 0 ? 'transform 200ms cubic-bezier(0.2, 0, 0, 1)' : 'none';
    row.style.transform = dx === 0 ? '' : `translate3d(${dx}px, 0, 0)`;
    if (dx > 0) hint.style.visibility = 'visible';
    hint.dataset.ready = String(lastStock !== null && dx >= TRIGGER_PX);
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (gesture.current) {
      // A second finger: this is not a swipe.
      gesture.current = null;
      move(0);
      return;
    }
    if (disabled || event.pointerType !== 'touch' || !event.isPrimary || event.clientX < EDGE_PX) return;
    // Dragging inside a note, or in the field being typed in, moves the text cursor.
    const target = event.target as HTMLElement;
    if (target.tagName === 'TEXTAREA' || (target.tagName === 'INPUT' && target === document.activeElement)) return;
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, swiping: false, dx: 0 };
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || g.id !== event.pointerId) return;
    const dx = event.clientX - g.x;
    const dy = event.clientY - g.y;
    if (!g.swiping) {
      if (Math.abs(dx) < START_PX && Math.abs(dy) < START_PX) return;
      if (dx < START_PX || dx < Math.abs(dy) * 1.2) {
        gesture.current = null; // scrolling, or a swipe to the left
        return;
      }
      g.swiping = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    g.dx = Math.max(0, Math.min(dx, MAX_PX));
    move(g.dx);
  }

  function onPointerEnd(event: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || g.id !== event.pointerId) return;
    gesture.current = null;
    if (!g.swiping) return;
    move(0);
    if (event.type === 'pointerup' && lastStock !== null && g.dx >= TRIGGER_PX) onSwipe();
  }

  return (
    <div className="relative overflow-hidden">
      <div
        ref={hintRef}
        aria-hidden="true"
        style={{ visibility: 'hidden' }}
        className="absolute inset-y-0 left-0 flex w-28 flex-col items-center justify-center bg-slate-400 text-white transition-colors data-[ready=true]:bg-green-600"
      >
        <span className="text-xs font-semibold">{lastStock === null ? 'No last' : 'Last count'}</span>
        <span className={lastStock === null ? 'text-xs font-semibold' : 'text-xl font-bold leading-tight'}>
          {lastStock ?? 'count'}
        </span>
      </div>
      <div
        ref={rowRef}
        className="relative px-5 py-2"
        style={{ ...style, touchAction: disabled ? undefined : 'pan-y pinch-zoom' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onTransitionEnd={(event) => {
          if (event.target === rowRef.current && !gesture.current && hintRef.current) {
            hintRef.current.style.visibility = 'hidden';
          }
        }}
      >
        {children}
      </div>
    </div>
  );
}
