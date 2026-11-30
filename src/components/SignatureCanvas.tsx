import React, { useEffect, useRef, useState } from 'react';
import { Eraser } from 'lucide-react';
import { estimateDataUrlBytes, MAX_SIGNATURE_BYTES } from '../domain/deliveries';

interface SignatureCanvasProps {
  value: string;
  onChange: (dataUrl: string) => void;
  disabled?: boolean;
}

export function SignatureCanvas({ value, onChange, disabled = false }: SignatureCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [sizeError, setSizeError] = useState<string | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (value) {
      const img = new Image();
      img.onload = () => {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      };
      img.src = value;
    }
  }, [value]);

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const { x, y } = getCoords(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1C1917';
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || disabled) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const { x, y } = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    if (!drawingRef.current || disabled) return;
    drawingRef.current = false;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const pngUrl = canvas.toDataURL('image/png');
    if (estimateDataUrlBytes(pngUrl) <= MAX_SIGNATURE_BYTES) {
      setSizeError(null);
      onChange(pngUrl);
      return;
    }

    // Reescalar para garantir <= 100 KB
    const offscreen = document.createElement('canvas');
    offscreen.width = 320;
    offscreen.height = 115;
    const octx = offscreen.getContext('2d');
    if (octx) {
      octx.fillStyle = '#FFFFFF';
      octx.fillRect(0, 0, offscreen.width, offscreen.height);
      octx.drawImage(canvas, 0, 0, offscreen.width, offscreen.height);
      const compactPng = offscreen.toDataURL('image/png');
      if (estimateDataUrlBytes(compactPng) <= MAX_SIGNATURE_BYTES) {
        setSizeError(null);
        onChange(compactPng);
        return;
      }
    }

    setSizeError('A assinatura ultrapassou 100 KB. Limpe e tente uma rubrica mais simples.');
  };

  const handleClear = () => {
    if (disabled) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    setSizeError(null);
    onChange('');
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-stone-700">
          Assinatura do cliente (opcional)
        </span>
        {!disabled && value && (
          <button
            type="button"
            onClick={handleClear}
            className="min-h-[36px] px-2.5 py-1 text-xs font-semibold text-stone-600 hover:text-stone-900 hover:bg-stone-100 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Eraser className="w-3.5 h-3.5" />
            <span>Limpar</span>
          </button>
        )}
      </div>

      <div className="border border-stone-300 rounded-xl overflow-hidden bg-white">
        <canvas
          ref={canvasRef}
          width={460}
          height={160}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`w-full h-36 touch-none block ${
            disabled ? 'cursor-default opacity-90' : 'cursor-crosshair'
          }`}
        />
      </div>

      {sizeError ? (
        <p className="text-xs text-red-700 font-medium">{sizeError}</p>
      ) : (
        <p className="text-xs text-stone-500">
          {value
            ? `Assinatura registada (${Math.round(estimateDataUrlBytes(value) / 1024)} KB PNG)`
            : 'Desenhe com o dedo ou rato dentro da caixa acima.'}
        </p>
      )}
    </div>
  );
}
