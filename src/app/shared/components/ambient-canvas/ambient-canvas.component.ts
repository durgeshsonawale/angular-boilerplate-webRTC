import { isPlatformBrowser } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  inject,
  viewChild,
} from '@angular/core';

interface ParticleNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hue: string;
}

interface ClickRipple {
  x: number;
  y: number;
  radius: number;
  alpha: number;
}

@Component({
  selector: 'app-ambient-canvas',
  standalone: true,
  template: '<canvas #fieldCanvas class="ambient-field" aria-hidden="true"></canvas>',
  styles: [
    `
      .ambient-field {
        position: fixed;
        inset: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
        z-index: 0;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AmbientCanvasComponent implements AfterViewInit {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('fieldCanvas');

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const canvas = this.canvasRef()?.nativeElement;
    if (!canvas) {
      return;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const palette = ['255, 72, 24', '67, 97, 238', '56, 249, 215'];
    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    const pointer = { x: -9999, y: -9999, active: false };
    const ripples: ClickRipple[] = [];
    const nodes: ParticleNode[] = [];

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (nodes.length === 0) {
        const count = Math.min(46, Math.max(22, Math.floor((width * height) / 28000)));
        for (let i = 0; i < count; i++) {
          nodes.push({
            x: Math.random() * width,
            y: Math.random() * height,
            vx: (Math.random() - 0.5) * 0.45,
            vy: (Math.random() - 0.5) * 0.45,
            r: 1.4 + Math.random() * 2.2,
            hue: palette[i % palette.length],
          });
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    };

    const onPointerDown = (e: PointerEvent) => {
      ripples.push({ x: e.clientX, y: e.clientY, radius: 6, alpha: 0.55 });
    };

    const onPointerLeave = () => {
      pointer.active = false;
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave, { passive: true });

    let tick = 0;
    const drawFrame = () => {
      tick += 0.008;
      ctx.clearRect(0, 0, width, height);

      // Slow organic metaball washes
      const blobs = [
        {
          cx: width * (0.2 + Math.sin(tick) * 0.1),
          cy: height * (0.25 + Math.cos(tick * 0.8) * 0.09),
          rad: Math.max(width, height) * 0.4,
          color: 'rgba(67, 97, 238, 0.22)',
        },
        {
          cx: width * (0.78 + Math.cos(tick * 0.9) * 0.1),
          cy: height * (0.68 + Math.sin(tick * 0.7) * 0.1),
          rad: Math.max(width, height) * 0.38,
          color: 'rgba(255, 72, 24, 0.17)',
        },
        {
          cx: width * (0.5 + Math.sin(tick * 0.5) * 0.14),
          cy: height * (0.16 + Math.cos(tick) * 0.08),
          rad: Math.max(width, height) * 0.3,
          color: 'rgba(56, 249, 215, 0.11)',
        },
      ];

      for (const blob of blobs) {
        const grad = ctx.createRadialGradient(blob.cx, blob.cy, 0, blob.cx, blob.cy, blob.rad);
        grad.addColorStop(0, blob.color);
        grad.addColorStop(1, 'rgba(5, 5, 8, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      }

      // Interactive constellation web
      for (let i = 0; i < nodes.length; i++) {
        const p = nodes[i];
        if (!reducedMotion) {
          if (pointer.active) {
            const dx = p.x - pointer.x;
            const dy = p.y - pointer.y;
            const dist = Math.hypot(dx, dy);
            if (dist > 0 && dist < 140) {
              const force = ((140 - dist) / 140) * 0.55;
              p.vx += (dx / dist) * force;
              p.vy += (dy / dist) * force;
            }
          }
          p.vx *= 0.985;
          p.vy *= 0.985;
          p.x += p.vx;
          p.y += p.vy;

          if (p.x < 0 || p.x > width) p.vx *= -1;
          if (p.y < 0 || p.y > height) p.vy *= -1;
          p.x = Math.max(0, Math.min(width, p.x));
          p.y = Math.max(0, Math.min(height, p.y));
        }

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${p.hue}, 0.55)`;
        ctx.fill();

        for (let j = i + 1; j < nodes.length; j++) {
          const q = nodes[j];
          const d = Math.hypot(p.x - q.x, p.y - q.y);
          if (d < 130) {
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            ctx.strokeStyle = `rgba(248, 246, 242, ${(1 - d / 130) * 0.08})`;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      }

      // Pointer aura & click shockwaves
      if (pointer.active) {
        const pGrad = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, 170);
        pGrad.addColorStop(0, 'rgba(255, 72, 24, 0.1)');
        pGrad.addColorStop(1, 'rgba(255, 72, 24, 0)');
        ctx.fillStyle = pGrad;
        ctx.fillRect(pointer.x - 170, pointer.y - 170, 340, 340);
      }

      for (let i = ripples.length - 1; i >= 0; i--) {
        const rip = ripples[i];
        rip.radius += 5.5;
        rip.alpha *= 0.93;
        ctx.beginPath();
        ctx.arc(rip.x, rip.y, rip.radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255, 72, 24, ${rip.alpha.toFixed(2)})`;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        if (rip.alpha < 0.03) {
          ripples.splice(i, 1);
        }
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    drawFrame();

    this.destroyRef.onDestroy(() => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerleave', onPointerLeave);
    });
  }
}
