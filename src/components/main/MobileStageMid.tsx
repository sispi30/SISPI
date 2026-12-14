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
  const polyB = useRef<SVGPolygonElement>(null);
  const polyW = useRef<SVGPolygonElement>(null);
  const edgeRef = useRef<SVGRectElement>(null);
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
  const geo = useRef({ cx: 500, cy: 560, w: 1000, h: 700 });
  const aim = useRef({ x: -1, y: -1, t: 0, cur: 0, px: 0, py: 0 });
  geo.current = { cx: box.w / 2, cy: box.h * 0.8, w: box.w, h: box.h };
  useEffect(() => {
    let id = 0, n = 0, last = 0;
    let nodes: HTMLElement[] = [], pars: SVGGElement[] = [];
    const loop = (now: number) => {
      id = requestAnimationFrame(loop);
      if (now - last < 30) return;   // 약 30fps로 충분
      last = now;
      const g = geo.current, a = aim.current, s = stageRef.current;
      if (!s) return;
      const idle = now - a.t > 3500 || a.x < 0;
      let tg: number;
      if (idle) tg = Math.sin(now / 6000) * 55;
      else {
        const dx = a.x - g.cx, dy = a.y - g.cy;
        tg = dy > -4 ? (dx < 0 ? -80 : 80) : Math.max(-80, Math.min(80, (Math.atan2(dx, -dy) * 180) / Math.PI));
      }
      a.cur += (tg - a.cur) * 0.08;
      const r = (a.cur * Math.PI) / 180, sn = Math.sin(r), cs = Math.cos(r), Lg = Math.hypot(g.w, g.h) * 2;
      const nx = -cs, ny = -sn;   // 진행 방향 (sn, -cs) 의 왼쪽 = 파란 쪽
      const p0 = [g.cx + sn * Lg, g.cy - cs * Lg], p1 = [g.cx - sn * Lg, g.cy + cs * Lg];
      const poly = (k: number) => `${p0[0]},${p0[1]} ${p1[0]},${p1[1]} ${p1[0] + nx * Lg * k},${p1[1] + ny * Lg * k} ${p0[0] + nx * Lg * k},${p0[1] + ny * Lg * k}`;
      polyB.current?.setAttribute('points', poly(1));
      polyW.current?.setAttribute('points', poly(-1));
      edgeRef.current?.setAttribute('transform', `rotate(${a.cur} ${g.cx} ${g.cy})`);
      // 반짝이 시차
      const tx = idle ? 0 : (a.x / g.w * 2 - 1) * 14, ty = idle ? 0 : (a.y / g.h * 2 - 1) * 14;
      a.px += (tx - a.px) * 0.15; a.py += (ty - a.py) * 0.15;
      if (!pars.length || n++ % 60 === 0) pars = Array.from(s.querySelectorAll<SVGGElement>('.md-par'));
      nodes = Array.from(s.querySelectorAll<HTMLElement>('.md-node,.md-title'));
      for (const e of pars) (e.style as CSSStyleDeclaration & { translate: string }).translate = `${a.px.toFixed(1)}px ${a.py.toFixed(1)}px`;
      // 글씨(DOM)는 중심이 어느 쪽에 있는지에 따라 흰색/파란색 클래스만 바꾼다
      const sr = s.getBoundingClientRect();
      for (const e of nodes) {
        const b = e.getBoundingClientRect();
        const vx = b.left + b.width / 2 - sr.left - g.cx, vy = b.top + b.height / 2 - sr.top - g.cy;
        e.classList.toggle('tb', vx * nx + vy * ny > 0 && b.top - sr.top < g.cy);
      }
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, []);
  const onMove = (e: React.PointerEvent) => { const r = stageRef.current?.getBoundingClientRect(); aim.current.x = e.clientX - (r?.left ?? 0); aim.current.y = e.clientY - (r?.top ?? 0); aim.current.t = performance.now(); };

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
  const spin = (dur: number, rev?: boolean) => <animateTransform attributeName="transform" type="rotate" from={rev ? '360 640 360' : '0 640 360'} to={rev ? '0 640 360' : '360 640 360'} dur={`${dur}s`} repeatCount="indefinite" />;

  /** 선·눈금·숫자·별자리 한 벌 (currentColor) — 파란 쪽에는 흰색, 흰 쪽에는 파란색으로 두 번 그린다 */
  const lines = () => (
    <>
      <g className="md-ringsg" transform={`translate(${cx - R * 1.06 - 300 * k} ${cy - R * 1.06 - 20 * k}) scale(${k})`}>
        {INTRO_RINGS.filter(c => c.cls !== 'dash').map(c => <circle key={c.r} cx="640" cy="360" r={c.r} className={c.cls} />)}
        <g>{spin(140)}{INTRO_RINGS.filter(c => c.cls === 'dash').map(c => <circle key={c.r} cx="640" cy="360" r={c.r} className="dash" />)}</g>
        <g className="cn">{spin(240)}{INTRO_CONS.map((d, i) => <polyline key={i} points={d} />)}</g>
      </g>
      <g className="md-par"><g transform={`translate(${cx - R * 1.06 - 300 * k} ${cy - R * 1.06 - 20 * k}) scale(${k})`} className="md-spk">
        {INTRO_SPARKS.map(([x, y, r], i) => <path key={i} d={introSparkle(x, y, r * 2)} />)}
      </g></g>
      <g className="md-par">
        {XS.map(([x, y, s, d], i) => (
          <path key={i} className="md-twk" d={CROSS_D} transform={`translate(${(x / 100) * box.w} ${(y / 100) * cy}) scale(${s / 24})`} style={{ animationDelay: `${d}s` }} />
        ))}
      </g>
      <g className="md-tk">
        <path d={`M${cx - R} ${cy}A${R} ${R} 0 0 1 ${cx + R} ${cy}`} className="arc" />
        {ticks.map((t, i) => <line key={i} x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2} className={t.maj ? 'maj' : ''} />)}
        {roman.map(r => <text key={r.s} x={r.x} y={r.y} transform={`rotate(${r.a} ${r.x} ${r.y})`} textAnchor="middle" dominantBaseline="middle">{r.s}</text>)}
        <polyline className="cl" points={pts.map(p => `${p.x},${p.y}`).join(' ')} />
        <line className="hz" x1="0" x2={box.w} y1={cy} y2={cy} />
      </g>
      <g className="md-cs">
        {items.map((_, i) => {
          const c = conOf(i), p = pts[i], on = i === sel;
          return (
            <g key={i} className={on ? 'on' : ''} transform={`translate(${p.x - 70} ${p.y - 62})`}>
              <polyline points={c.map(q => q.join(',')).join(' ')} />
              {c.map((q, j) => <path key={j} d={introSparkle(q[0], q[1], j % 3 === 0 ? 5 : 2.6)} />)}
            </g>
          );
        })}
      </g>
    </>
  );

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

        {/* 하늘 — 한 장의 SVG: 파란 쪽(파란 배경 + 별 + 흰 선) / 흰 쪽(파란 선), 경계에 빛줄기 */}
        <svg className="md-sky" width={box.w} height={box.h} aria-hidden="true">
          <defs>
            <clipPath id="mdTop"><rect x="0" y="0" width={box.w} height={cy} /></clipPath>
            <clipPath id="mdB"><polygon ref={polyB} points="" /></clipPath>
            <clipPath id="mdW"><polygon ref={polyW} points="" /></clipPath>
            <linearGradient id="mdBlue" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#1E50CB" stopOpacity="1" /><stop offset=".55" stopColor="#1E50CB" /><stop offset="1" stopColor="#2a62e0" />
            </linearGradient>
            <linearGradient id="mdEdge" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset=".5" stopColor="#fff" stopOpacity=".75" /><stop offset="1" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
          </defs>
          <g clipPath="url(#mdTop)">
            <g clipPath="url(#mdB)">
              <rect x="0" y="0" width={box.w} height={cy} fill="url(#mdBlue)" />
              <g className="md-bs">{bgStars.map((s, i) => <circle key={i} cx={s.x * box.w} cy={s.y * cy} r={s.z} className={s.tw ? 'tw' : ''} style={{ animationDelay: `${s.d}s` }} />)}</g>
              <g className="md-lines" style={{ color: '#fff' }}>{lines()}</g>
            </g>
            <g clipPath="url(#mdW)"><g className="md-lines" style={{ color: 'var(--is-ac)' }}>{lines()}</g></g>
            <rect ref={edgeRef} x={cx - 70} y={cy - 2400} width="140" height="4800" fill="url(#mdEdge)" />
          </g>
        </svg>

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
      <div className="md-card">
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
