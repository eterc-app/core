"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useWidgetState } from "./widget-state";

export function FileStateWidget({
  label,
  stateKey,
}: {
  label: string;
  stateKey: string;
}) {
  const { setValue } = useWidgetState();
  return (
    <label className="grid gap-1 border border-border bg-background p-3">
      <span className="text-xs text-muted-foreground">{label}</span>
      <input
        type="file"
        className="text-sm"
        onChange={(event) =>
          setValue(stateKey, event.target.files?.[0]?.name ?? "")
        }
      />
    </label>
  );
}

export function SignatureWidget({
  label,
  stateKey,
}: {
  label: string;
  stateKey: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef(false);
  const [empty, setEmpty] = useState(true);
  const { setValue } = useWidgetState();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.lineWidth = 2;
    context.lineCap = "round";
    context.strokeStyle = "rgb(17, 17, 17)";
  }, []);

  const point = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const start = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    drawing.current = true;
    const { x, y } = point(event);
    context.beginPath();
    context.moveTo(x, y);
    setEmpty(false);
  };

  const move = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const context = canvasRef.current?.getContext("2d");
    if (!context) return;
    const { x, y } = point(event);
    context.lineTo(x, y);
    context.stroke();
  };

  const end = () => {
    drawing.current = false;
    const canvas = canvasRef.current;
    if (canvas) setValue(stateKey, canvas.toDataURL("image/png"));
  };

  const clear = () => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    setEmpty(true);
    setValue(stateKey, "");
  };

  return (
    <div className="grid gap-2 border border-border bg-background p-3">
      <span className="text-xs text-muted-foreground">{label}</span>
      <canvas
        ref={canvasRef}
        width={600}
        height={160}
        className="h-40 w-full touch-none border border-border bg-control"
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerLeave={end}
      />
      <Button type="button" size="sm" variant="outline" onClick={clear} disabled={empty}>
        Clear
      </Button>
    </div>
  );
}
