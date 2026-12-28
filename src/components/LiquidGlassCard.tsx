import React, { useCallback, useRef, useState } from "react";
import { motion } from "motion/react";

interface RipplePoint {
  id: number;
  x: number;
  y: number;
}

interface LiquidGlassCardProps {
  as?: "div" | "button" | "a";
  href?: string;
  onClick?: () => void;
  variant?: "velvet" | "gold";
  className?: string;
  children: React.ReactNode;
  ariaLabel?: string;
}

export const LiquidGlassCard: React.FC<LiquidGlassCardProps> = ({
  as = "div",
  href,
  onClick,
  variant = "velvet",
  className = "",
  children,
  ariaLabel,
}) => {
  const cardRef = useRef<HTMLElement>(null);
  const rippleIdRef = useRef(0);
  const [ripples, setRipples] = useState<RipplePoint[]>([]);
  const [tilt, setTilt] = useState({ rotateX: 0, rotateY: 0 });
  const [glow, setGlow] = useState({ x: 50, y: 50, visible: false });

  const spawnRipple = useCallback((clientX: number, clientY: number) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const id = ++rippleIdRef.current;
    setRipples((prev) => [...prev.slice(-2), { id, x, y }]);
    window.setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== id));
    }, 900);
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== "mouse") return;
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;

    setGlow({
      x: Math.round(relX * 100),
      y: Math.round(relY * 100),
      visible: true,
    });

    setTilt({
      rotateX: (0.5 - relY) * 3.8,
      rotateY: (relX - 0.5) * 4.2,
    });
  };

  const handlePointerLeave = () => {
    setTilt({ rotateX: 0, rotateY: 0 });
    setGlow((prev) => ({ ...prev, visible: false }));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    spawnRipple(e.clientX, e.clientY);
  };

  const baseGlass =
    variant === "gold" ? "clube-liquid-card-gold" : "clube-liquid-card";

  const sharedProps = {
    animate: {
      rotateX: tilt.rotateX,
      rotateY: tilt.rotateY,
    },
    transition: {
      rotateX: { type: "spring" as const, stiffness: 200, damping: 24, mass: 0.7 },
      rotateY: { type: "spring" as const, stiffness: 200, damping: 24, mass: 0.7 },
    },
    onPointerMove: handlePointerMove,
    onPointerLeave: handlePointerLeave,
    onPointerDown: handlePointerDown,
    style: { transformPerspective: 1000 },
    className: `${baseGlass} group overflow-hidden [transform-style:preserve-3d] ${className}`,
  };

  const interactiveEffects = (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[5] transition-opacity duration-300"
        style={{
          opacity: glow.visible ? 1 : 0,
          background:
            variant === "gold"
              ? `radial-gradient(240px circle at ${glow.x}% ${glow.y}%, rgba(242, 203, 121, 0.22) 0%, rgba(216, 42, 113, 0.1) 46%, transparent 74%)`
              : `radial-gradient(230px circle at ${glow.x}% ${glow.y}%, rgba(242, 203, 121, 0.14) 0%, rgba(216, 42, 113, 0.08) 44%, transparent 72%)`,
        }}
      />
      <div aria-hidden="true" className="clube-caustic-wave z-[6]" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[7] overflow-hidden"
      >
        {ripples.map((r) => (
          <span
            key={r.id}
            className="clube-ripple-ring"
            style={{ left: r.x, top: r.y }}
          />
        ))}
      </div>
    </>
  );

  if (as === "a" && href) {
    return (
      <motion.a
        ref={cardRef as React.RefObject<HTMLAnchorElement>}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={ariaLabel}
        {...sharedProps}
      >
        {children}
        {interactiveEffects}
      </motion.a>
    );
  }

  if (as === "button") {
    return (
      <motion.button
        ref={cardRef as React.RefObject<HTMLButtonElement>}
        type="button"
        onClick={onClick}
        aria-label={ariaLabel}
        {...sharedProps}
      >
        {children}
        {interactiveEffects}
      </motion.button>
    );
  }

  return (
    <motion.div
      ref={cardRef as React.RefObject<HTMLDivElement>}
      onClick={onClick}
      aria-label={ariaLabel}
      {...sharedProps}
    >
      {children}
      {interactiveEffects}
    </motion.div>
  );
};
