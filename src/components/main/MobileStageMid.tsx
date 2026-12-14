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

/** 회전하는 반평면 — 경계 오른쪽을 잘라 내고 안쪽 내용은 반대로 돌려 똑바로 세운다(마스크 없이 transform만 쓰므로 모바일에서도 깜빡이지 않는다) */
function Cut({ px, py, bw, bh, z, children }: { px: number; py: number; bw: number; bh: number; z?: number; children: React.ReactNode }) {
  const L = Math.hypot(Math.max(px, bw - px), Math.max(py, bh - py)) + 6;   // 기준점에서 가장 먼 모서리까지만 덮는다(큰 레이어는 모바일 GPU 메모리를 많이 쓴다)
  return (
    <div className="md-cut" style={{ left: px - L, top: py - L, width: L, height: 2 * L, transformOrigin: `${L}px ${L}px`, zIndex: z }}>
      <div className="md-cut-in" style={{ left: L - px, top: L - py, width: bw, height: bh, transformOrigin: `${px}px ${py}px` }}>{children}</div>
    </div>
  );
}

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
  const [opening, setOpening] = useState(true);   // 인트로 화면처럼 중앙에서 원이 퍼지며 열린다
  const [box, setBox] = useState({ w: 1000, h: 700 });
  const stageRef = useRef<HTMLElement>(null);
  const anchorRef = useRef<HTMLDivElement>(null);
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

  // 파랑/흰색 경계가 중앙 원을 중심으로 돌며 마우스 방향을 따라간다(가만히 있으면 천천히 저절로 흔들린다)
  const geo = useRef({ cx: 500, cy: 560, R: 400 });
  const aim = useRef({ x: -1, y: -1, t: 0, cur: 0 });
  geo.current = { cx: box.w / 2, cy: box.h * 0.8, R: Math.max(220, Math.min(box.w * 0.44, box.h * 0.66)) };
  useEffect(() => {
    let id = 0;
    let cuts: HTMLElement[] = [], ins: HTMLElement[] = [], edge: HTMLElement | null = null, n = 0;
    const loop = (now: number) => {
      const g = geo.current, a = aim.current, s = stageRef.current;
      if (s) {
        let tg: number;
        if (now - a.t > 3500 || a.x < 0) tg = Math.sin(now / 6000) * 55;
        else {
          const dx = a.x - g.cx, dy = a.y - g.cy;
          tg = dy > -4 ? (dx < 0 ? -80 : 80) : Math.max(-80, Math.min(80, (Math.atan2(dx, -dy) * 180) / Math.PI));
        }
        a.cur += (tg - a.cur) * 0.05;
        if (!cuts.length || n++ % 90 === 0) {
          cuts = Array.from(s.querySelectorAll<HTMLElement>('.md-cut')); ins = Array.from(s.querySelectorAll<HTMLElement>('.md-cut-in')); edge = s.querySelector<HTMLElement>('.md-edge');
        }
        for (const e of cuts) e.style.transform = `rotate(${a.cur}deg)`;
        for (const e of ins) e.style.transform = `rotate(${-a.cur}deg)`;
        if (edge) edge.style.transform = `translate(-50%,-50%) rotate(${a.cur}deg)`;
      }
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, []);
  const onMove = (e: React.PointerEvent) => { const r = stageRef.current?.getBoundingClientRect(); if (r && stageRef.current) { stageRef.current.style.setProperty('--px', String((e.clientX - r.left) / r.width * 2 - 1)); stageRef.current.style.setProperty('--py', String((e.clientY - r.top) / r.height * 2 - 1)); } aim.current.x = e.clientX - (r?.left ?? 0); aim.current.y = e.clientY - (r?.top ?? 0); aim.current.t = performance.now(); };

  const go = (href: string) => { setWarp(true); setTimeout(() => nav(href), 380); };
  const cur = items[Math.min(sel, N - 1)];
  const step = (d: number) => setSel(s => (N ? (s + d + N) % N : 0));

  const cx = box.w / 2, cy = box.h * 0.8;
  const R = Math.max(220, Math.min(box.w * 0.44, box.h * 0.66));
  const pts = items.map((_, i) => {
    const th = ((198 + ((i + .5) * 144) / Math.max(N, 1)) * Math.PI) / 180, r = R * RADII[i % RADII.length];
    return { x: cx + Math.cos(th) * r, y: cy + Math.sin(th) * r };
  });
  const ticks = Array.from({ length: 61 }, (_, i) => {
    const deg = 180 + i * 3, th = (deg * Math.PI) / 180, maj = i % 5 === 0;
    return { x1: cx + Math.cos(th) * R, y1: cy + Math.sin(th) * R, x2: cx + Math.cos(th) * (R - (maj ? 14 : 7)), y2: cy + Math.sin(th) * (R - (maj ? 14 : 7)), maj };
  });
  const stars = Array.from({ length: 110 }, (_, i) => ({ a: Math.PI + rnd(i, 11) * Math.PI, r: Math.sqrt(rnd(i, 12)), z: .5 + rnd(i, 13) * 1.5, tw: i % 3 === 0, d: rnd(i, 14) * 4 }));
  const bgStars = Array.from({ length: 170 }, (_, i) => ({ x: rnd(i, 21), y: rnd(i, 22), z: .5 + rnd(i, 23) * 1.5, tw: i % 3 === 0, d: rnd(i, 24) * 4 }));
  const roman = ROMAN.map((s, i) => {
    const th = ((180 + (i + .5) * 15) * Math.PI) / 180;
    return { s, x: cx + Math.cos(th) * (R + 30), y: cy + Math.sin(th) * (R + 30), a: (i + .5) * 15 - 90 };
  });

  const fg = (w: boolean) => (
    <div className={`md-fgw${w ? ' w' : ''}`} aria-hidden={w ? true : undefined}>
      <svg className="md-ticks" width={box.w} height={box.h} aria-hidden="true">
        <path d={`M${cx - R} ${cy}A${R} ${R} 0 0 1 ${cx + R} ${cy}`} className="arc" />
        {ticks.map((t, i) => <line key={i} x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2} className={t.maj ? 'maj' : ''} />)}
        {roman.map(r => <text key={r.s} x={r.x} y={r.y} transform={`rotate(${r.a} ${r.x} ${r.y})`} textAnchor="middle" dominantBaseline="middle">{r.s}</text>)}
        <polyline className="md-cl" points={pts.map(p => `${p.x},${p.y}`).join(' ')} />
        <line className="md-hz" x1="0" x2={box.w} y1={cy} y2={cy} />
      </svg>
      <svg className="md-sp" width={box.w} height={box.h} aria-hidden="true">
        <g transform={`translate(${cx - R * 1.06 - 300 * (R * 2.12 / 680)} ${cy - R * 1.06 - 20 * (R * 2.12 / 680)}) scale(${R * 2.12 / 680})`}>
          {INTRO_SPARKS.map(([x, y, r], i) => <path key={i} d={introSparkle(x, y, r * 2)} />)}
        </g>
      </svg>
      {XS.map(([x, y, s, d], i) => (
        <svg key={i} className="md-x" viewBox="-14 -14 28 28" style={{ left: `${x}%`, top: `${(y / 100) * (cy / box.h) * 100}%`, width: s, height: s, animationDelay: `${d}s` }}><path d={CROSS_D} /></svg>
      ))}
      <svg className="md-cons" width={box.w} height={box.h} aria-hidden="true">
        {items.map((_, i) => {
          const c = conOf(i), p = pts[i], on = i === sel;
          return (
            <g key={i} className={on ? 'on' : ''} transform={`translate(${p.x - 70} ${p.y - 62})`}>
              <polyline points={c.map(q => q.join(',')).join(' ')} />
              {c.map((q, k) => <path key={k} d={introSparkle(q[0], q[1], k % 3 === 0 ? 5 : 2.6)} />)}
            </g>
          );
        })}
      </svg>
      {items.map((it, i) => {
        const p = pts[i]; const on = i === sel;
        const inner = (<><i /><span><b>{it.label}</b><em>{it.num}{it.children ? ` · ${it.children.length}` : ''}</em></span></>);
        return w
          ? <div key={it.key} className={`md-node${on ? ' on' : ''}`} style={{ left: p.x, top: p.y }}>{inner}</div>
          : (
            <button type="button" key={it.key} className={`md-node${on ? ' on' : ''}`} style={{ left: p.x, top: p.y }}
              onMouseEnter={() => setSel(i)} onFocus={() => setSel(i)}
              onClick={() => { if (!on) { setSel(i); return; } const h = it.href ?? it.children?.[0]?.href; if (h) go(h); }}>
              {inner}
            </button>
          );
      })}
      {/* 왼쪽 제목 */}
      <div className="md-title" key={`t${sel}`}>
        <div className="md-t-top">{subtitle || title}</div>
        <h2>{cur?.label}</h2>
        <div className="md-t-no">NO.{cur?.num}</div>
        <div className="md-t-v" aria-hidden="true">{(cur?.label || '').toUpperCase()}.</div>
      </div>

    </div>
  );
  const rings = (w: boolean) => (
    <svg className={`md-rings${w ? ' w' : ''}`} viewBox="300 20 680 680" style={{ height: R * 2.12 }}>
      {INTRO_RINGS.filter(c => c.cls !== 'dash').map(c => <circle key={c.r} cx="640" cy="360" r={c.r} className={c.cls} />)}
      <g className="md-spin">{INTRO_RINGS.filter(c => c.cls === 'dash').map(c => <circle key={c.r} cx="640" cy="360" r={c.r} className="dash" />)}</g>
      <g className="md-spin cons">{INTRO_CONS.map((d, k) => <polyline key={k} points={d} />)}</g>
    </svg>
  );

  return (
    <section ref={stageRef} className={`md-stage${warp ? ' warp' : ''}${opening ? ' opening' : ''}`} style={vars} aria-label="메뉴" onPointerMove={onMove}>
      <div className="md-dust" aria-hidden="true" />
      <div className={!ready ? 'md-pre' : opening ? 'md-in' : 'md-live'} style={{ transformOrigin: `${cx}px ${cy}px`, ['--ox' as string]: `${cx}px`, ['--oy' as string]: `${cy}px` }}
        onAnimationEnd={e => { if (e.target === e.currentTarget && e.animationName === 'isOpen') setOpening(false); }}>
      {/* 반반 우주 — 화면 전체. 경계는 중앙 원의 궤도를 따라 마우스 쪽으로 돈다 */}
      <div className="md-bgs" aria-hidden="true" style={{ height: cy }}>
        <div className="sp-w"><i className="w1" /><i className="w2" /></div>
        <Cut px={cx} py={cy} bw={box.w} bh={cy}>
        <div className="sp-b">
          <i className="n1" /><i className="n2" />
          <svg width={box.w} height={box.h} viewBox={`0 0 ${box.w} ${box.h}`}>
            {bgStars.map((s, i) => <circle key={i} cx={s.x * box.w} cy={s.y * box.h} r={s.z} className={s.tw ? 'tw' : ''} style={{ animationDelay: `${s.d}s` }} />)}
          </svg>
        </div>
        </Cut>
        <div className="md-edge" style={{ left: cx, top: cy }} />
      </div>
      {/* 영상처럼 안개가 낀 배경 — 연기 무늬(한 번만 그림)가 아주 천천히 흐른다 */}
      <div className="md-smoke" aria-hidden="true">
        <svg width="100%" height="100%" preserveAspectRatio="none">
          <filter id="mdSmk" x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency=".0045 .009" numOctaves="4" seed="7" result="n" />
            <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  2.4 0 0 0 -.95" result="a" />
            <feFlood floodColor="currentColor" result="c" />
            <feComposite in="c" in2="a" operator="in" />
          </filter>
          <rect width="100%" height="100%" filter="url(#mdSmk)" />
        </svg>
      </div>
      <div className="md-smoke b" aria-hidden="true" />
      <div className="md-floor" aria-hidden="true" />
      {/* 지평선 아래 — 반원 라인 (영상 아래쪽의 호) */}
      <svg className="md-under" width={box.w} height={box.h} aria-hidden="true">
        {[1.02, .8, .58, .34].map((k, i) => <path key={i} d={`M${cx - R * k} ${cy + 118 + i * 30 + R * k * .5}A${R * k} ${R * k * .5} 0 0 1 ${cx + R * k} ${cy + 118 + i * 30 + R * k * .5}`} style={{ opacity: .75 - i * .15 }} className={i % 2 ? 'dsh' : ''} />)}
      </svg>

      {/* 반원 시계판 */}
      <div className="md-half" style={{ left: cx - R * 1.06, top: cy - R * 1.06, width: R * 2.12, height: R * 1.06 }} aria-hidden="true">
        {rings(false)}
        <Cut px={R * 1.06} py={R * 1.06} bw={R * 2.12} bh={R * 2.12}>{rings(true)}</Cut>
        <span className="md-halo" style={{ width: R * .62, height: R * .62 }} />
        {img && <span className="md-art" style={{ width: R * .62, height: R * .62, backgroundImage: `url("${img}")` }} />}
        <span className="md-core" style={{ width: R * .3, height: R * .3 }}><svg viewBox="-100 -100 200 200"><g ref={starRef}><path fillRule="evenodd" transform="rotate(-32)" d={STAR_D} /></g></svg></span>
      </div>

      {/* 눈금 · 별자리 · 메뉴 — 파란 쪽(왼쪽)에서는 흰색, 흰 쪽(오른쪽)에서는 파란색으로 두 겹을 겹친다 */}
      {fg(false)}
      <Cut px={cx} py={cy} bw={box.w} bh={box.h} z={3}>{fg(true)}</Cut>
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
