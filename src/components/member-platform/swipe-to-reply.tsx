import {
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { Reply } from "lucide-react";

// Swiping a message to the right answers it, the gesture people already know from
// messaging apps. The gesture is pointer based, so a finger and a mouse both work;
// a vertical drag is left to the message list so scrolling still feels normal.

const TRIGGER_DISTANCE = 44;
const MAX_DRAG = 72;

export function SwipeToReply({
  onReply,
  children,
  className = "",
}: {
  onReply: (() => void) | undefined;
  children: ReactNode;
  className?: string | undefined;
}) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const origin = useRef<{ x: number; y: number; pointerId: number } | null>(null);
  const dragged = useRef(false);

  function reset() {
    origin.current = null;
    dragged.current = false;
    setOffset(0);
    setDragging(false);
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!onReply) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    origin.current = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
    dragged.current = false;
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const start = origin.current;
    if (!start || start.pointerId !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;

    if (!dragged.current) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      // Vertical movement belongs to the message list, and only a rightward drag replies.
      if (Math.abs(dy) > Math.abs(dx) || dx <= 0) {
        origin.current = null;
        return;
      }
      dragged.current = true;
      setDragging(true);
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Pointer capture is optional: the drag still works without it.
      }
    }

    setOffset(Math.min(MAX_DRAG, Math.max(0, dx)));
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    if (!origin.current) return;
    const answered = offset >= TRIGGER_DISTANCE;
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Pointer capture was never taken, so there is nothing to release.
    }
    origin.current = null;
    setOffset(0);
    setDragging(false);
    if (answered) onReply?.();
  }

  // A drag must not also count as a tap on the message or one of its links.
  function handleClickCapture(event: ReactMouseEvent<HTMLDivElement>) {
    if (!dragged.current) return;
    dragged.current = false;
    event.preventDefault();
    event.stopPropagation();
  }

  const progress = Math.min(1, offset / TRIGGER_DISTANCE);

  return (
    <div
      className={`chat-swipe ${className} ${dragging ? "is-dragging" : ""}`.trim()}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={reset}
      onClickCapture={handleClickCapture}
    >
      {onReply && (
        <>
          <span
            className="chat-swipe-hint"
            aria-hidden="true"
            style={{
              opacity: progress,
              transform: `translateY(-50%) scale(${0.7 + progress * 0.3})`,
            }}
          >
            <Reply size={15} />
          </span>
          <button
            type="button"
            className="chat-reply-button"
            aria-label="Reply to this message"
            title="Reply"
            onClick={onReply}
          >
            <Reply size={14} />
          </button>
        </>
      )}
      <div
        className="chat-swipe-content"
        style={{
          transform: offset ? `translateX(${offset}px)` : undefined,
          transition: dragging ? "none" : "transform 160ms ease",
        }}
      >
        {children}
      </div>
    </div>
  );
}
