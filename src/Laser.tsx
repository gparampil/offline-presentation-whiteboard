import { useEffect, useRef } from 'react';

const FADE_MS = 1100;
const COLOUR = '255, 64, 88';

interface Dot {
  x: number;
  y: number;
  t: number;
  /** First point of a new stroke: do not join it to the previous one */
  start: boolean;
}

/** A pointer dot that leaves a fading trail while the mouse button is held. */
export function Laser() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    let trail: Dot[] = [];
    let cursor: { x: number; y: number } | null = null;
    let down = false;
    let raf = 0;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = () => {
      const now = performance.now();
      trail = trail.filter((d) => now - d.t < FADE_MS);
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      ctx.lineCap = 'round';
      ctx.shadowColor = `rgba(${COLOUR}, 0.9)`;
      ctx.shadowBlur = 10;
      for (let i = 1; i < trail.length; i++) {
        const a = trail[i - 1];
        const b = trail[i];
        if (b.start) continue;
        const life = 1 - (now - b.t) / FADE_MS;
        ctx.strokeStyle = `rgba(${COLOUR}, ${life})`;
        ctx.lineWidth = 2 + 3.5 * life;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      if (cursor) {
        ctx.fillStyle = `rgb(${COLOUR})`;
        ctx.beginPath();
        ctx.arc(cursor.x, cursor.y, down ? 5 : 4, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };

    const move = (e: PointerEvent) => {
      cursor = { x: e.clientX, y: e.clientY };
      if (down) trail.push({ x: e.clientX, y: e.clientY, t: performance.now(), start: false });
    };
    const press = (e: PointerEvent) => {
      // Buttons on the toolbar still need to work while the laser is on.
      if (e.button !== 0 || (e.target as Element).closest?.('.panel')) return;
      down = true;
      trail.push({ x: e.clientX, y: e.clientY, t: performance.now(), start: true });
    };
    const release = () => {
      down = false;
    };
    const leave = () => {
      cursor = null;
    };

    resize();
    raf = requestAnimationFrame(draw);
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerdown', press);
    window.addEventListener('pointerup', release);
    document.documentElement.addEventListener('pointerleave', leave);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerdown', press);
      window.removeEventListener('pointerup', release);
      document.documentElement.removeEventListener('pointerleave', leave);
    };
  }, []);

  return <canvas ref={ref} className="laser" />;
}
