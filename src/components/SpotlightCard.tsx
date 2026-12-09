import React, { useRef, useState } from 'react';

interface SpotlightCardProps {
  children: React.ReactNode;
  className?: string;
  enableTilt?: boolean;
}

export const SpotlightCard: React.FC<SpotlightCardProps> = ({
  children,
  className = '',
  enableTilt = true,
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ x: number; y: number; active: boolean }>({
    x: 50,
    y: 50,
    active: false,
  });
  const [tilt, setTilt] = useState<{ rx: number; ry: number }>({ rx: 0, ry: 0 });

  const updatePointer = (clientX: number, clientY: number) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = ((clientX - rect.left) / rect.width) * 100;
    const py = ((clientY - rect.top) / rect.height) * 100;
    setCoords({ x: px, y: py, active: true });

    if (enableTilt) {
      const rx = ((py - 50) / 50) * -3.5;
      const ry = ((px - 50) / 50) * 3.5;
      setTilt({ rx, ry });
    }
  };

  const resetPointer = () => {
    setCoords((prev) => ({ ...prev, active: false }));
    setTilt({ rx: 0, ry: 0 });
  };

  return (
    <div
      ref={cardRef}
      onMouseMove={(e) => updatePointer(e.clientX, e.clientY)}
      onMouseLeave={resetPointer}
      onTouchStart={(e) => {
        const touch = e.touches[0];
        if (touch) updatePointer(touch.clientX, touch.clientY);
      }}
      onTouchEnd={resetPointer}
      className={`spotlight-card relative transition-transform duration-200 ease-out active:scale-[0.985] ${className}`}
      style={{
        transform:
          coords.active && enableTilt
            ? `perspective(900px) rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg) translateY(-2px)`
            : 'perspective(900px) rotateX(0deg) rotateY(0deg) translateY(0px)',
      }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-200"
        style={{
          opacity: coords.active ? 1 : 0,
          background: `radial-gradient(380px circle at ${coords.x}% ${coords.y}%, rgba(29, 78, 216, 0.10), rgba(249, 115, 22, 0.08) 45%, transparent 72%)`,
        }}
      />
      <div className="relative z-10 h-full flex flex-col">{children}</div>
    </div>
  );
};
