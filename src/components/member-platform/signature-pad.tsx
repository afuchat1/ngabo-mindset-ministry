import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Eraser, PenLine, Type } from "lucide-react";
import { LETTER_SIGNATURE_FONT, type LetterSignature } from "@/lib/letters";
import "./letters.css";

// A signature box in the spirit of a Jotform signature field: draw with a pen
// or finger, or switch to Type and sign in a script face, with ink colours and
// a Clear action. The saved signature is drawn above the signer's name.
const WIDTH = 600;
const HEIGHT = 180;

const INKS = [
  { label: "Black", value: "#1f1c18" },
  { label: "Navy", value: "#343c6a" },
  { label: "Blue", value: "#0c0c91" },
  { label: "Red", value: "#b80f00" },
] as const;

type Mode = "draw" | "type";

export function SignaturePad({
  name,
  value,
  onChange,
}: {
  name: string;
  value: LetterSignature | null;
  onChange: (signature: LetterSignature | null) => void;
}) {
  const [mode, setMode] = useState<Mode>(value?.mode ?? "draw");
  const [color, setColor] = useState(value?.color ?? INKS[0].value);
  const [typed, setTyped] = useState(value?.mode === "type" ? value.value : "");
  const [hasInk, setHasInk] = useState(value?.mode === "draw");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawnRef = useRef(value?.mode === "draw" ? value.value : "");
  const drawing = useRef(false);
  const lastPoint = useRef<{ x: number; y: number } | null>(null);

  function context() {
    return canvasRef.current?.getContext("2d") ?? null;
  }

  function clearCanvas() {
    const canvas = canvasRef.current;
    const ctx = context();
    if (canvas && ctx) ctx.clearRect(0, 0, WIDTH, HEIGHT);
  }

  function loadDrawn(data: string) {
    clearCanvas();
    const ctx = context();
    if (!data || !ctx) {
      setHasInk(false);
      return;
    }
    const image = new Image();
    image.onload = () => {
      clearCanvas();
      ctx.drawImage(image, 0, 0, WIDTH, HEIGHT);
      setHasInk(true);
    };
    image.src = data;
  }

  // Size the drawing surface once and restore a saved drawn signature.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    if (drawnRef.current) loadDrawn(drawnRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function point(event: ReactPointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * WIDTH,
      y: ((event.clientY - rect.top) / rect.height) * HEIGHT,
    };
  }

  function startStroke(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const ctx = context();
    if (!ctx) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const pointNow = point(event);
    drawing.current = true;
    lastPoint.current = pointNow;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(pointNow.x, pointNow.y, 1.4, 0, Math.PI * 2);
    ctx.fill();
    setHasInk(true);
  }

  function moveStroke(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!drawing.current || !lastPoint.current) return;
    const ctx = context();
    if (!ctx) return;
    const pointNow = point(event);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(lastPoint.current.x, lastPoint.current.y);
    ctx.lineTo(pointNow.x, pointNow.y);
    ctx.stroke();
    lastPoint.current = pointNow;
  }

  function endStroke(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    drawing.current = false;
    lastPoint.current = null;
    const data = event.currentTarget.toDataURL("image/png");
    drawnRef.current = data;
    onChange({ mode: "draw", value: data, color });
  }

  function switchMode(next: Mode) {
    if (next === mode) return;
    setMode(next);
    if (next === "draw") {
      loadDrawn(drawnRef.current);
      onChange(drawnRef.current ? { mode: "draw", value: drawnRef.current, color } : null);
    } else {
      onChange(typed.trim() ? { mode: "type", value: typed.trim(), color } : null);
    }
  }

  function changeTyped(next: string) {
    setTyped(next);
    const text = next.trim();
    onChange(text ? { mode: "type", value: text.slice(0, 120), color } : null);
  }

  function chooseColor(next: string) {
    setColor(next);
    if (mode === "type" && typed.trim()) {
      onChange({ mode: "type", value: typed.trim(), color: next });
    }
  }

  function clear() {
    if (mode === "draw") {
      drawnRef.current = "";
      clearCanvas();
      setHasInk(false);
    } else {
      setTyped("");
    }
    onChange(null);
  }

  return (
    <div className="ng-sig">
      <p className="ng-sig-label">{name}</p>
      <div className="ng-sig-box">
        <div className="ng-sig-tabs" role="tablist" aria-label={`Signature style for ${name}`}>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "draw"}
            className="ng-sig-tab"
            onClick={() => switchMode("draw")}
          >
            <PenLine size={13} aria-hidden="true" /> Draw
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "type"}
            className="ng-sig-tab"
            onClick={() => switchMode("type")}
          >
            <Type size={13} aria-hidden="true" /> Type
          </button>
        </div>
        <div className="ng-sig-stage">
          {mode === "draw" ? (
            <>
              <canvas
                ref={canvasRef}
                className="ng-sig-canvas"
                aria-label={`Signature drawing area for ${name}`}
                onPointerDown={startStroke}
                onPointerMove={moveStroke}
                onPointerUp={endStroke}
                onPointerCancel={endStroke}
              />
              {!hasInk && (
                <span className="ng-sig-placeholder" aria-hidden="true">
                  <PenLine size={17} /> Sign here — draw with your finger or mouse
                </span>
              )}
            </>
          ) : (
            <input
              type="text"
              className="ng-sig-input"
              aria-label={`Typed signature for ${name}`}
              placeholder="Type your signature"
              maxLength={120}
              value={typed}
              style={{ fontFamily: LETTER_SIGNATURE_FONT, color }}
              onChange={(event) => changeTyped(event.target.value)}
            />
          )}
        </div>
        <div className="ng-sig-foot">
          <div className="ng-sig-inks" role="group" aria-label="Signature ink colour">
            {INKS.map((ink) => (
              <button
                key={ink.value}
                type="button"
                className="ng-sig-ink"
                aria-label={`${ink.label} ink`}
                aria-pressed={color === ink.value}
                style={{ background: ink.value }}
                onClick={() => chooseColor(ink.value)}
              />
            ))}
          </div>
          <button type="button" className="ng-sig-clear" onClick={clear}>
            <Eraser size={12} aria-hidden="true" /> Clear
          </button>
        </div>
      </div>
    </div>
  );
}
