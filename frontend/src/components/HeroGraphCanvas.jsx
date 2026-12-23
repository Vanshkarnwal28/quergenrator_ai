import React, { useEffect, useRef } from 'react';

/**
 * High-DPI interactive knowledge-graph constellation canvas in a crisp white & light theme.
 * Oceanic blue, teal-cyan, and warm amber star nodes connected by fine gossamer edges,
 * fading cleanly into pure white behind left-aligned typography.
 */
export function HeroGraphCanvas({ className = '', opacity = 0.95, density = 95 }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let rafId = null;
    let width = 0;
    let height = 0;
    let mouse = { x: -9999, y: -9999 };

    const palette = [
      { core: '#1d6996', glow: 'rgba(29, 105, 150, 0.35)' },
      { core: '#0891b2', glow: 'rgba(8, 145, 178, 0.32)' },
      { core: '#0ea5e9', glow: 'rgba(14, 165, 233, 0.28)' },
      { core: '#d97706', glow: 'rgba(245, 158, 11, 0.35)' },
      { core: '#f59e0b', glow: 'rgba(251, 191, 36, 0.30)' },
      { core: '#334155', glow: 'rgba(71, 85, 105, 0.20)' },
    ];

    let nodes = [];
    let edges = [];
    let pulses = [];

    function initGraph() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(rect.width, 320);
      height = Math.max(rect.height, 320);
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const centerX = width * 0.74;
      const centerY = height * 0.5;
      const spreadX = width * 0.42;
      const spreadY = height * 0.55;

      nodes = [];
      for (let i = 0; i < density; i++) {
        const angle = Math.random() * Math.PI * 2;
        const radiusFactor = Math.pow(Math.random(), 0.78);
        const x = centerX + Math.cos(angle) * spreadX * radiusFactor;
        const y = centerY + Math.sin(angle) * spreadY * radiusFactor;
        const color = palette[Math.floor(Math.random() * palette.length)];
        const isHeroStar = Math.random() < 0.18;
        const size = isHeroStar ? 3.2 + Math.random() * 2.4 : 1.5 + Math.random() * 1.8;
        nodes.push({
          x,
          y,
          baseX: x,
          baseY: y,
          vx: (Math.random() - 0.5) * 0.16,
          vy: (Math.random() - 0.5) * 0.16,
          size,
          glowRadius: isHeroStar ? 18 + Math.random() * 14 : 7 + Math.random() * 6,
          color,
          twinklePhase: Math.random() * Math.PI * 2,
          twinkleSpeed: 0.012 + Math.random() * 0.018,
        });
      }

      edges = [];
      const maxDist = Math.min(width, height) * 0.25;
      for (let i = 0; i < nodes.length; i++) {
        let count = 0;
        for (let j = i + 1; j < nodes.length; j++) {
          const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y);
          if (d < maxDist && count < 6) {
            edges.push({ a: i, b: j, maxDist });
            count++;
          }
        }
      }

      pulses = Array.from({ length: 14 }, () => ({
        edgeIdx: Math.floor(Math.random() * Math.max(edges.length, 1)),
        t: Math.random(),
        speed: 0.003 + Math.random() * 0.004,
        amber: Math.random() > 0.55,
      }));
    }

    function draw() {
      ctx.clearRect(0, 0, width, height);

      // Soft airy cyan & warm amber wash behind cluster
      const washCyan = ctx.createRadialGradient(width * 0.73, height * 0.45, 10, width * 0.73, height * 0.45, width * 0.36);
      washCyan.addColorStop(0, 'rgba(14, 165, 233, 0.10)');
      washCyan.addColorStop(0.55, 'rgba(29, 105, 150, 0.04)');
      washCyan.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = washCyan;
      ctx.fillRect(0, 0, width, height);

      const washAmber = ctx.createRadialGradient(width * 0.79, height * 0.62, 5, width * 0.79, height * 0.62, width * 0.26);
      washAmber.addColorStop(0, 'rgba(245, 158, 11, 0.10)');
      washAmber.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = washAmber;
      ctx.fillRect(0, 0, width, height);

      for (const n of nodes) {
        n.x += n.vx;
        n.y += n.vy;
        if (Math.abs(n.x - n.baseX) > 32) n.vx *= -1;
        if (Math.abs(n.y - n.baseY) > 32) n.vy *= -1;
        n.twinklePhase += n.twinkleSpeed;
      }

      ctx.lineWidth = 0.8;
      for (const e of edges) {
        const na = nodes[e.a];
        const nb = nodes[e.b];
        const d = Math.hypot(na.x - nb.x, na.y - nb.y);
        if (d > e.maxDist * 1.2) continue;

        const midX = (na.x + nb.x) / 2;
        const leftFade = Math.max(0, Math.min(1, (midX - width * 0.25) / (width * 0.26)));
        const baseAlpha = (1 - d / (e.maxDist * 1.2)) * 0.28 * leftFade;
        if (baseAlpha <= 0.01) continue;

        const mouseDist = Math.hypot(midX - mouse.x, (na.y + nb.y) / 2 - mouse.y);
        const hoverBoost = mouseDist < 120 ? (1 - mouseDist / 120) * 0.35 : 0;

        ctx.strokeStyle = hoverBoost > 0.05
          ? `rgba(29, 105, 150, ${Math.min(0.75, baseAlpha + hoverBoost)})`
          : `rgba(100, 116, 139, ${baseAlpha})`;
        ctx.beginPath();
        ctx.moveTo(na.x, na.y);
        ctx.lineTo(nb.x, nb.y);
        ctx.stroke();
      }

      for (const p of pulses) {
        const e = edges[p.edgeIdx];
        if (!e) continue;
        p.t += p.speed;
        if (p.t >= 1) {
          p.t = 0;
          p.edgeIdx = Math.floor(Math.random() * edges.length);
          continue;
        }
        const na = nodes[e.a];
        const nb = nodes[e.b];
        const px = na.x + (nb.x - na.x) * p.t;
        const py = na.y + (nb.y - na.y) * p.t;
        if (px < width * 0.32) continue;
        ctx.fillStyle = p.amber ? 'rgba(217, 119, 6, 0.85)' : 'rgba(29, 105, 150, 0.85)';
        ctx.beginPath();
        ctx.arc(px, py, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }

      for (const n of nodes) {
        const leftFade = Math.max(0, Math.min(1, (n.x - width * 0.24) / (width * 0.24)));
        if (leftFade <= 0.01) continue;
        const twinkle = 0.8 + 0.2 * Math.sin(n.twinklePhase);
        const radius = n.glowRadius * twinkle;

        const grad = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, radius);
        grad.addColorStop(0, n.color.glow);
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

        ctx.globalAlpha = leftFade * opacity;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(n.x, n.y, radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = n.color.core;
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      // Soft white left & bottom fades so dark headline stays razor-sharp
      const leftMask = ctx.createLinearGradient(0, 0, width * 0.54, 0);
      leftMask.addColorStop(0, 'rgba(255, 255, 255, 1)');
      leftMask.addColorStop(0.55, 'rgba(255, 255, 255, 0.88)');
      leftMask.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = leftMask;
      ctx.fillRect(0, 0, width * 0.54, height);

      const bottomMask = ctx.createLinearGradient(0, height * 0.78, 0, height);
      bottomMask.addColorStop(0, 'rgba(255, 255, 255, 0)');
      bottomMask.addColorStop(1, 'rgba(255, 255, 255, 0.96)');
      ctx.fillStyle = bottomMask;
      ctx.fillRect(0, height * 0.78, width, height * 0.22);

      rafId = requestAnimationFrame(draw);
    }

    const onMove = (evt) => {
      const rect = canvas.getBoundingClientRect();
      mouse.x = evt.clientX - rect.left;
      mouse.y = evt.clientY - rect.top;
    };
    const onLeave = () => {
      mouse.x = -9999;
      mouse.y = -9999;
    };

    initGraph();
    draw();
    window.addEventListener('resize', initGraph);
    canvas.addEventListener('mousemove', onMove);
    canvas.addEventListener('mouseleave', onLeave);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', initGraph);
      canvas.removeEventListener('mousemove', onMove);
      canvas.removeEventListener('mouseleave', onLeave);
    };
  }, [density, opacity]);

  return <canvas ref={canvasRef} className={`w-full h-full block ${className}`} aria-hidden="true" />;
}

export function BrandMark({ size = 28, showSub = false }) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <line x1="8" y1="22" x2="17" y2="10" stroke="#1d6996" strokeWidth="1.8" strokeOpacity="0.65" />
        <line x1="17" y1="10" x2="27" y2="17" stroke="#d97706" strokeWidth="1.8" strokeOpacity="0.7" />
        <line x1="8" y1="22" x2="22" y2="27" stroke="#0891b2" strokeWidth="1.6" strokeOpacity="0.55" />
        <line x1="27" y1="17" x2="22" y2="27" stroke="#64748b" strokeWidth="1.4" strokeOpacity="0.45" />
        <circle cx="8" cy="22" r="4.1" fill="#0f172a" />
        <circle cx="17" cy="10" r="3.7" fill="#1d6996" />
        <circle cx="27" cy="17" r="3.5" fill="#d97706" />
        <circle cx="22" cy="27" r="3.0" fill="#0891b2" />
        <circle cx="15" cy="20" r="1.9" fill="#0284c7" />
      </svg>
      <span className="leading-tight">
        <span className="text-[19px] font-bold tracking-tight text-slate-900">graphquery</span>
        <span className="text-[19px] font-medium tracking-tight text-[#1d6996] ml-1">ai</span>
        {showSub && (
          <span className="block text-[9px] font-semibold uppercase tracking-[0.16em] text-slate-400">
            Enterprise SLM Platform
          </span>
        )}
      </span>
    </span>
  );
}
