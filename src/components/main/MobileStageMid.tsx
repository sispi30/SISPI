'use client';
// 중형 메인 뷰 v2 — 반원 천문 시계판: 지평선 위로 솟은 반원, 둘레의 로마 숫자 눈금, 안쪽에 별처럼 떠 있는 메뉴(점 + 이름),
// 점끼리 이어진 별자리 선, 지평선 가운데의 빛나는 별(인트로 별), 왼쪽의 큰 제목, 선택이 바뀔 때 지나가는 빛줄기, 아래쪽의 하위 메뉴.
// 색은 인트로 화면에서 설정한 값(--is-*)을 그대로 쓴다. 메뉴 = 홈페이지에 등록된 메뉴.
import React, { useEffect, useRef, useState } from 'react';
import { INTRO_RINGS, INTRO_CONS, introSparkle, INTRO_SPARKS } from '@/lib/introSky';
import type { SmItem } from '@/components/main/MobileStageSmall';

interface RecentRow { key: string; title: string; where: string; date: string; href: string }
interface DiaryRow { key: string; title: string; date: string; href: string; mood: string; icon: string; color: string }

const STAR_D = 'M0 -96Q1.6 -1.6 96 0Q1.6 1.6 0 96Q-1.6 1.6 -96 0Q-1.6 -1.6 0 -96ZM0 -30Q-3 -3 -30 0Q-3 3 0 30Q3 3 30 0Q3 -3 0 -30Z';
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const CROSS_D = 'M0-12Q.7-.7 12 0Q.7.7 0 12Q-.7.7-12 0Q-.7-.7 0-12Z';
/** 깜빡이는 큰 십자별 — [x%, y%, 크기px, 지연s] (지평선 위쪽 화면 전체) */
const XS: [number, number, number, number][] = [[92, 14, 30, 0], [3, 46, 22, .8], [97, 50, 18, 1.6], [48, 4, 14, .4], [27, 22, 16, 2.1], [73, 20, 20, 1.2], [12, 66, 26, 2.6], [88, 70, 16, .3]];
const RADII = [.86, .56];   // 바깥 호 · 안쪽 호를 번갈아

function rnd(i: number, k: number) { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); }
/** 메뉴마다 하나씩 — 별 6~8개를 가는 선으로 이은 작은 별자리(항목 번호로 모양이 정해진다) */
function conOf(i: number) {
  const n = 6 + (i % 3), pts: [number, number][] = [];
  for (let k = 0; k < n; k++) pts.push([14 + rnd(i * 7 + k, 1) * 112 | 0, 8 + rnd(i * 7 + k, 2) * 74 | 0]);
  pts.sort((a, b) => a[0] - b[0]);
  return pts;
}

export function MidStage({ items, recent, diary, vars, img, title, subtitle, nav, starRef }: {
  items: SmItem[]; recent: RecentRow[]; diary: DiaryRow[]; vars: React.CSSProperties; img: string | null | undefined;
  title: string; subtitle: string; nav: (href: string) => void; starRef: React.RefObject<SVGGElement | null>;
}) {
  const [sel, setSel] = useState(0);
  const [tab, setTab] = useState<'recent' | 'diary'>('recent');
  const [warp, setWarp] = useState(false);
  const [ready, setReady] = useState(false);
  const [opening, setOpening] = useState(true);   // 열릴 때 중앙에서 커지며 나타난다(transform/opacity만 사용)
  const [box, setBox] = useState({ w: 1000, h: 700 });
  const stageRef = useRef<HTMLElement>(null);
  const anchorRef = useRef<HTMLDivElement>(null);
  const cvRef = useRef<HTMLCanvasElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const [dpr, setDpr] = useState(1);
  useEffect(() => { setDpr(Math.min(window.devicePixelRatio || 1, 2)); }, []);
  const N = items.length;

  useEffect(() => {
    const root = document.documentElement;
    const m = () => {
      const s = stageRef.current?.getBoundingClientRect(); if (s) { setBox({ w: s.width, h: s.height }); setReady(true); }
      const a = anchorRef.current?.getBoundingClientRect();
      if (a) { root.style.setProperty('--ms-vb', `${a.bottom}px`); root.style.setProperty('--ms-vr', `${a.right}px`); }
    };
    m();
    const ro = new ResizeObserver(m);
    if (stageRef.current) ro.observe(stageRef.current);
    const t = setTimeout(m, 300);
    return () => { ro.disconnect(); clearTimeout(t); root.style.removeProperty('--ms-vb'); root.style.removeProperty('--ms-vr'); };
  }, []);

  // 파랑/흰색 경계: 중앙 원을 지나는 선이 마우스 방향으로 돈다(가만히 있으면 천천히 저절로 흔들림).
  // 한 장의 SVG 안에서 clipPath 두 개(파란 쪽/흰 쪽)의 점만 바꾼다 → 큰 합성 레이어·마스크가 없어 모바일에서도 안정적.
  type G = { w: number; h: number; cx: number; cy: number; R: number; k: number; sel: number; selT: number;
    pts: { x: number; y: number }[]; ticks: { x1: number; y1: number; x2: number; y2: number; maj: boolean }[];
    roman: { s: string; x: number; y: number; a: number }[]; bgs: { x: number; y: number; z: number; tw: boolean; d: number }[] };
  const gx = useRef<G>({ w: 1000, h: 700, cx: 500, cy: 560, R: 400, k: 1, sel: 0, selT: 0, pts: [], ticks: [], roman: [], bgs: [] });
  const aim = useRef({ x: -1, y: -1, t: 0, cur: 0, px: 0, py: 0 });
  useEffect(() => {
    let id = 0, last = 0, colT = -9999, accent = '#2255ff', nodes: HTMLElement[] = [];
    const rings = INTRO_RINGS;
    const cons = INTRO_CONS.map(d => { const v = String(d).trim().split(/[\s,]+/).map(Number); const o: number[][] = []; for (let q = 0; q + 1 < v.length; q += 2) o.push([v[q], v[q + 1]]); return o; });
    const spk = INTRO_SPARKS.map(([x, y, r]) => new Path2D(introSparkle(x, y, r * 2)));
    const cross = new Path2D(CROSS_D);
    let itemCons: { pl: number[][]; sp: Path2D[] }[] = [];
    const tw = (tm: number, d: number, per: number) => .12 + .83 * (.5 - .5 * Math.cos(2 * Math.PI * ((tm / 1000 - d) / per)));
    const loop = (now: number) => {
      id = requestAnimationFrame(loop);
      if (now - last < 32) return;   // 약 30fps
      last = now;
      const g = gx.current, a = aim.current, s = stageRef.current, cv = cvRef.current;
      if (!s || !cv) return;
      const ctx = cv.getContext('2d'); if (!ctx) return;
      const { w, h, cx, cy, R, k } = g;
      const idle = now - a.t > 3500 || a.x < 0;
      let tg: number;
      if (idle) tg = Math.sin(now / 6000) * 55;
      else {
        const dx = a.x - cx, dy = a.y - cy;
        tg = dy > -4 ? (dx < 0 ? -80 : 80) : Math.max(-80, Math.min(80, (Math.atan2(dx, -dy) * 180) / Math.PI));
      }
      a.cur += (tg - a.cur) * 0.08;
      const r = (a.cur * Math.PI) / 180, sn = Math.sin(r), cs = Math.cos(r), Lg = Math.hypot(w, h) * 2;
      const nx = -cs, ny = -sn;   // 파란 쪽 방향
      const p0 = [cx + sn * Lg, cy - cs * Lg], p1 = [cx - sn * Lg, cy + cs * Lg];
      const tx = idle ? 0 : (a.x / w * 2 - 1) * 14, ty = idle ? 0 : (a.y / h * 2 - 1) * 14;
      a.px += (tx - a.px) * 0.15; a.py += (ty - a.py) * 0.15;
      if (now - colT > 1500) { colT = now; const v = getComputedStyle(s).getPropertyValue('--is-ac').trim(); if (v) accent = v; }
      if (itemCons.length !== g.pts.length) itemCons = g.pts.map((_, q) => { const pl = conOf(q); return { pl, sp: pl.map((c, m) => new Path2D(introSparkle(c[0], c[1], m % 3 === 0 ? 5 : 2.6))) }; });

      const dp = cv.width / Math.max(w, 1);
      ctx.setTransform(dp, 0, 0, dp, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const lines = (color: string) => {
        ctx.strokeStyle = color; ctx.fillStyle = color; ctx.setLineDash([]); ctx.lineDashOffset = 0; ctx.globalAlpha = 1;
        ctx.save(); ctx.translate(cx - R * 1.06 - 300 * k, cy - R * 1.06 - 20 * k); ctx.scale(k, k);
        for (const c of rings) {
          const cls = String(c.cls || ''); ctx.save();
          if (cls === 'dash') { ctx.translate(640, 360); ctx.rotate((now / 140000) * 2 * Math.PI); ctx.translate(-640, -360); ctx.setLineDash([6, 8]); ctx.globalAlpha = .85; ctx.lineWidth = 1.4; }
          else if (cls === 'gd') { ctx.setLineDash([6, 8]); ctx.globalAlpha = .85; ctx.lineWidth = 1.4; }
          else if (cls === 'dot') { ctx.setLineDash([1, 5]); ctx.globalAlpha = .75; ctx.lineWidth = 1.4; }
          else if (cls === 'tick') { ctx.setLineDash([1, 5]); ctx.globalAlpha = .3; ctx.lineWidth = 8; }
          else { ctx.globalAlpha = .75; ctx.lineWidth = 1.4; }
          ctx.beginPath(); ctx.arc(640, 360, c.r, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
        }
        ctx.save(); ctx.translate(640, 360); ctx.rotate((now / 240000) * 2 * Math.PI); ctx.translate(-640, -360); ctx.globalAlpha = .4; ctx.lineWidth = 1;
        for (const pl of cons) { ctx.beginPath(); pl.forEach((q, m) => (m ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.stroke(); }
        ctx.restore();
        ctx.save(); ctx.translate(a.px / k, a.py / k); for (const sp of spk) ctx.fill(sp); ctx.restore();
        ctx.restore();
        for (const [x, y, sz, d] of XS) {
          ctx.save(); ctx.globalAlpha = tw(now, d, 3.4); ctx.translate((x / 100) * w + a.px, (y / 100) * cy + a.py); ctx.scale(sz / 24, sz / 24); ctx.fill(cross); ctx.restore();
        }
        ctx.save(); ctx.globalAlpha = .8; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(cx, cy, R, Math.PI, Math.PI * 2); ctx.stroke(); ctx.restore();
        for (const tk of g.ticks) { ctx.globalAlpha = tk.maj ? 1 : .55; ctx.lineWidth = tk.maj ? 1.6 : 1; ctx.beginPath(); ctx.moveTo(tk.x1, tk.y1); ctx.lineTo(tk.x2, tk.y2); ctx.stroke(); }
        ctx.globalAlpha = 1; ctx.font = "700 30px 'Cormorant Garamond','Noto Serif KR',Georgia,serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        for (const rm of g.roman) { ctx.save(); ctx.translate(rm.x, rm.y); ctx.rotate((rm.a * Math.PI) / 180); ctx.fillText(rm.s, 0, 0); ctx.restore(); }
        ctx.save(); ctx.globalAlpha = .35; ctx.lineWidth = 1; ctx.setLineDash([3, 5]); ctx.beginPath(); g.pts.forEach((q, m) => (m ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke(); ctx.restore();
        ctx.save(); ctx.globalAlpha = .8; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(w, cy); ctx.stroke(); ctx.restore();
        g.pts.forEach((q, m) => {
          const ic = itemCons[m]; if (!ic) return;
          const on = m === g.sel, prog = on ? Math.min(1, (now - g.selT) / 1100) : 1;
          ctx.save(); ctx.translate(q.x - 70, q.y - 62); ctx.lineWidth = .9;
          ctx.globalAlpha = on ? 1 : .45; ctx.setLineDash(on ? [240, 240] : []); ctx.lineDashOffset = on ? 240 * (1 - prog) : 0;
          ctx.beginPath(); ic.pl.forEach((c, n2) => (n2 ? ctx.lineTo(c[0], c[1]) : ctx.moveTo(c[0], c[1]))); ctx.stroke();
          ctx.setLineDash([]); ctx.globalAlpha = on ? 1 : .5; for (const sp of ic.sp) ctx.fill(sp);
          ctx.restore();
        });
        ctx.globalAlpha = 1;
      };
      const side = (kk: number) => {
        ctx.beginPath(); ctx.rect(0, 0, w, cy); ctx.clip();
        ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]);
        ctx.lineTo(p1[0] + nx * Lg * kk, p1[1] + ny * Lg * kk); ctx.lineTo(p0[0] + nx * Lg * kk, p0[1] + ny * Lg * kk); ctx.closePath(); ctx.clip();
      };
      ctx.save(); side(1);
      const gr = ctx.createLinearGradient(0, 0, 0, cy); gr.addColorStop(0, '#1E50CB'); gr.addColorStop(.55, '#1E50CB'); gr.addColorStop(1, '#2a62e0');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, w, cy);
      ctx.fillStyle = '#fff';
      for (const st of g.bgs) { ctx.globalAlpha = st.tw ? tw(now, st.d, 3.6) : .9; ctx.beginPath(); ctx.arc(st.x * w, st.y * cy, st.z, 0, Math.PI * 2); ctx.fill(); }
      ctx.globalAlpha = 1; lines('#fff');
      ctx.restore();
      ctx.save(); side(-1); lines(accent); ctx.restore();
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, cy); ctx.clip(); ctx.translate(cx, cy); ctx.rotate(r);
      const eg = ctx.createLinearGradient(-70, 0, 70, 0); eg.addColorStop(0, 'rgba(255,255,255,0)'); eg.addColorStop(.5, 'rgba(255,255,255,.75)'); eg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = eg; ctx.fillRect(-70, -2400, 140, 4800); ctx.restore();

      nodes = Array.from(s.querySelectorAll<HTMLElement>('.md-node,.md-title'));
      const sr = s.getBoundingClientRect();
      for (const e of nodes) {
        const b = e.getBoundingClientRect();
        const vx = b.left + b.width / 2 - sr.left - cx, vy = b.top + b.height / 2 - sr.top - cy;
        e.classList.toggle('tb', vx * nx + vy * ny > 0 && b.top - sr.top < cy);
      }
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, []);
  const onMove = (e: React.PointerEvent) => { const r = stageRef.current?.getBoundingClientRect(); aim.current.x = e.clientX - (r?.left ?? 0); aim.current.y = e.clientY - (r?.top ?? 0); aim.current.t = performance.now(); };

  // 최신글 카드: 지평선 아래 사각형 영역(높이 20%) 안에 들어오도록 화면 크기에 맞춰 축소
  useEffect(() => {
    const c = cardRef.current; if (!c) return;
    const oh = c.offsetHeight || 1, ow = c.offsetWidth || 1;
    const s = Math.max(.4, Math.min(1, (box.h * 0.2 - 28) / oh, (box.w * 0.4 - 24) / ow));
    c.style.transform = s < 1 ? `scale(${s.toFixed(3)})` : '';
  }, [box.w, box.h, tab, recent.length, diary.length, ready]);

  const go = (href: string) => { setWarp(true); setTimeout(() => nav(href), 380); };
  const cur = items[Math.min(sel, N - 1)];
  const step = (d: number) => setSel(s => (N ? (s + d + N) % N : 0));

  const cx = box.w / 2, cy = box.h * 0.8;
  const R = Math.max(220, Math.min(box.w * 0.44, box.h * 0.66));
  const k = (R * 2.12) / 680;
  const pts = items.map((_, i) => {
    const th = ((198 + ((i + .5) * 144) / Math.max(N, 1)) * Math.PI) / 180, r = R * RADII[i % RADII.length];
    return { x: cx + Math.cos(th) * r, y: cy + Math.sin(th) * r };
  });
  const ticks = Array.from({ length: 61 }, (_, i) => {
    const deg = 180 + i * 3, th = (deg * Math.PI) / 180, maj = i % 5 === 0;
    return { x1: cx + Math.cos(th) * R, y1: cy + Math.sin(th) * R, x2: cx + Math.cos(th) * (R - (maj ? 14 : 7)), y2: cy + Math.sin(th) * (R - (maj ? 14 : 7)), maj };
  });
  const bgStars = Array.from({ length: 150 }, (_, i) => ({ x: rnd(i, 21), y: rnd(i, 22), z: .5 + rnd(i, 23) * 1.5, tw: i % 3 === 0, d: rnd(i, 24) * 4 }));
  const roman = ROMAN.map((s, i) => {
    const th = ((180 + (i + .5) * 15) * Math.PI) / 180;
    return { s, x: cx + Math.cos(th) * (R + 30), y: cy + Math.sin(th) * (R + 30), a: (i + .5) * 15 - 90 };
  });
  gx.current = { ...gx.current, w: box.w, h: box.h, cx, cy, R, k, sel, pts, ticks, roman, bgs: bgStars };
  useEffect(() => { gx.current.selT = performance.now(); }, [sel]);
  return (
    <section ref={stageRef} className={`md-stage${warp ? ' warp' : ''}${opening ? ' opening' : ''}`} style={vars} aria-label="메뉴" onPointerMove={onMove}>
      <div className="md-dust" aria-hidden="true" />
      <div className={!ready ? 'md-pre' : opening ? 'md-in' : 'md-live'}
        onAnimationEnd={e => { if (e.target === e.currentTarget && e.animationName === 'mdZoomFade') setOpening(false); }}>
        {/* 흰 쪽 배경(고정) */}
        <div className="md-bgs" aria-hidden="true" style={{ height: cy }}><div className="sp-w"><i className="w1" /><i className="w2" /></div></div>
        <div className="md-floor" aria-hidden="true" />
        <svg className="md-under" width={box.w} height={box.h} aria-hidden="true">
          {[1.02, .8, .58, .34].map((q, i) => <path key={i} d={`M${cx - R * q} ${cy + 118 + i * 30 + R * q * .5}A${R * q} ${R * q * .5} 0 0 1 ${cx + R * q} ${cy + 118 + i * 30 + R * q * .5}`} style={{ opacity: .75 - i * .15 }} className={i % 2 ? 'dsh' : ''} />)}
        </svg>

        {/* 하늘 — 캔버스 한 장(파란 쪽/흰 쪽/선/별/빛줄기를 모두 여기에 그린다) */}
        <canvas ref={cvRef} className="md-sky" width={Math.round(box.w * dpr)} height={Math.round(box.h * dpr)} style={{ width: box.w, height: box.h }} aria-hidden="true" />

        {/* 가운데 별 */}
        <div className="md-half md-half-top" style={{ left: cx - R * 1.06, top: cy - R * 1.06, width: R * 2.12, height: R * 1.06 }} aria-hidden="true">
          <span className="md-halo" style={{ width: R * .62, height: R * .62 }} />
          {img && <span className="md-art" style={{ width: R * .62, height: R * .62, backgroundImage: `url("${img}")` }} />}
          <span className="md-core" style={{ width: R * .3, height: R * .3 }}><svg viewBox="-100 -100 200 200"><g ref={starRef}><path fillRule="evenodd" transform="rotate(-32)" d={STAR_D} /></g></svg></span>
        </div>

        {/* 메뉴 글씨(DOM) · 왼쪽 제목 — 어느 쪽에 있느냐에 따라 흰색/파란색 */}
        <div className="md-nodes">
          {items.map((it, i) => {
            const p = pts[i]; const on = i === sel;
            return (
              <button type="button" key={it.key} className={`md-node${on ? ' on' : ''}`} style={{ left: p.x, top: p.y }}
                onMouseEnter={() => setSel(i)} onFocus={() => setSel(i)}
                onClick={() => { if (!on) { setSel(i); return; } const h = it.href ?? it.children?.[0]?.href; if (h) go(h); }}>
                <i /><span><b>{it.label}</b><em>{it.num}{it.children ? ` · ${it.children.length}` : ''}</em></span>
              </button>
            );
          })}
          <div className="md-title" key={`t${sel}`}>
            <div className="md-t-top">{subtitle || title}</div>
            <h2>{cur?.label}</h2>
            <div className="md-t-no">NO.{cur?.num}</div>
            <div className="md-t-v" aria-hidden="true">{(cur?.label || '').toUpperCase()}.</div>
          </div>
        </div>

      {/* 오른쪽 위 — 최신글 / 무드 일기 */}
      <div className="md-card" ref={cardRef}>
        <div className="ms-tabs">
          <button type="button" className={tab === 'recent' ? 'on' : ''} onClick={() => setTab('recent')}>RECENT ENTRIES</button>
          {diary.length > 0 && <button type="button" className={tab === 'diary' ? 'on' : ''} onClick={() => setTab('diary')}>MOOD DIARY</button>}
        </div>
        <ol className="ms-rows">
          {(tab === 'recent' || diary.length === 0 ? recent.slice(0, 3).map((r, i) => (
            <li key={r.key}><button type="button" onClick={() => go(r.href)}><em>{String(i + 1).padStart(2, '0')}</em><span>{r.title}</span><i>{r.where} · {r.date.slice(5, 10).replace('-', '.')}</i></button></li>
          )) : diary.slice(0, 3).map(r => (
            <li key={r.key}><button type="button" onClick={() => go(r.href)}><em className="mood" style={{ background: `color-mix(in srgb, ${r.color} 22%, transparent)`, color: r.color }}>{r.icon}</em><span>{r.title}</span><i>{r.mood ? `${r.mood} · ` : ''}{r.date.slice(5, 10).replace('-', '.')}</i></button></li>
          )))}
          {(tab === 'recent' || diary.length === 0) && recent.length === 0 && <li className="ms-empty">새 글이 없습니다</li>}
        </ol>
      </div>


      {/* 지평선 아래 — 선택한 메뉴의 하위 항목 + 이전/다음 */}
      <div className="md-sub" key={`s${sel}`}>
        <button type="button" className="md-arr" aria-label="이전" onClick={() => step(-1)}>←</button>
        {(() => {
          const list = cur?.children?.length ? cur.children : cur?.href ? [{ label: 'OPEN', href: cur.href }] : [];
          const mid = (list.length - 1) / 2;
          return list.map((c, k) => (
            <button type="button" className="md-sc" key={c.href} style={{ transform: `translateY(${((k - mid) ** 2 * 5).toFixed(1)}px)` }} onClick={() => go(c.href)}>
              <b>{c.label}</b><em>{String(k + 1).padStart(2, '0')}</em><s />
            </button>
          ));
        })()}
        <button type="button" className="md-arr" aria-label="다음" onClick={() => step(1)}>→</button>
      </div>
        <div className="md-foot">{(title || '').toUpperCase()}</div>
      </div>
      <div className="md-anchor" ref={anchorRef} aria-hidden="true" />
    </section>
  );
}
