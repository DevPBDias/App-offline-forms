"use client";

import { useEffect, useRef } from "react";

export function CroquiCanvas({
  value,
  onChange,
}: {
  value?: string;
  onChange: (value: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let active = true;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (value) {
      const image = new Image();
      image.onload = () => {
        if (active) ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      };
      image.src = value;
    }
    return () => {
      active = false;
    };
  }, [value]);

  const point = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const exportValue = () => {
    if (canvasRef.current) onChange(canvasRef.current.toDataURL("image/png"));
  };

  return (
    <div className="grid gap-2">
      <canvas
        ref={canvasRef}
        width={720}
        height={420}
        className="h-[260px] w-full max-w-full touch-none rounded-lg border-2 border-teal-200 bg-white"
        onPointerDown={(event) => {
          drawing.current = true;
          event.currentTarget.setPointerCapture(event.pointerId);
          const ctx = event.currentTarget.getContext("2d");
          const p = point(event);
          ctx?.beginPath();
          ctx?.moveTo(p.x, p.y);
        }}
        onPointerMove={(event) => {
          if (!drawing.current) return;
          const ctx = event.currentTarget.getContext("2d");
          const p = point(event);
          if (!ctx) return;
          ctx.strokeStyle = "#0f766e";
          ctx.lineWidth = 5;
          ctx.lineCap = "round";
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }}
        onPointerUp={(event) => {
          drawing.current = false;
          event.currentTarget.releasePointerCapture(event.pointerId);
          exportValue();
        }}
        onPointerLeave={() => {
          drawing.current = false;
          exportValue();
        }}
        aria-label="Area para desenhar o croqui da nascente"
      />
      <button
        type="button"
        className="min-h-11 rounded-lg border border-teal-200 px-4 font-semibold text-slate-800"
        onClick={() => {
          const canvas = canvasRef.current;
          const ctx = canvas?.getContext("2d");
          if (!canvas || !ctx) return;
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          onChange("");
        }}
      >
        Limpar croqui
      </button>
    </div>
  );
}
