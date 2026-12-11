'use client';
// 소형(모바일) 메인 뷰 v2 — 두 참고 영상의 느낌:
//  · 영상 2: 어두운 별밭 위의 별자리 시계판(둥근 원판) + 눈금 · 위쪽 별자리 기호 줄 · 둥근 호를 따라 돌아가는 메뉴(드래그로 돌림)
//  · 영상 1: 첫 장면의 파편이 흩어지며 원판이 자리를 잡는 전환(열릴 때 파편이 사방으로 흩어진다)
// 색은 인트로 화면에서 설정한 값(--is-*)을 그대로 쓴다. 메뉴 = 홈페이지에 등록된 메뉴.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { INTRO_RINGS, INTRO_CONS, INTRO_SPARKS, introSparkle } from '@/lib/introSky';

export interface SmItem { key: string; num: string; label: string; href?: string; children?: { label: string; href: string }[] }
interface RecentRow { key: string; title: string; where: string; date: string; href: string }
interface DiaryRow { key: string; title: string; date: string; href: string; mood: string; icon: string; color: string }

const STAR_D = 'M0 -96Q1.6 -1.6 96 0Q1.6 1.6 0 96Q-1.6 1.6 -96 0Q-1.6 -1.6 0 -96ZM0 -30Q-3 -3 -30 0Q-3 3 0 30Q3 3 30 0Q3 -3 0 -30Z';
const ZODIAC = '♈︎♉︎♊︎♋︎♌︎♍︎♎︎♏︎♐︎♑︎♒︎♓︎'.match(/.︎/gu) ?? [];
const CROSS_D = 'M0-12Q.7-.7 12 0Q.7.7 0 12Q-.7.7-12 0Q-.7-.7 0-12Z';
/** 별밭의 큰 십자별 — [x%, y%, 크기px, 깜빡임 지연s] */
const CROSSES: [number, number, number, number][] = [[8, 12, 26, 0], [88, 20, 34, .8], [14, 58, 18, 1.6], [92, 64, 22, .4], [50, 8, 14, 2.1], [30, 86, 20, 1.2], [76, 88, 16, 2.6]];
const POLYS = ['polygon(50% 0,100% 85%,0 100%)', 'polygon(10% 0,100% 20%,80% 100%,0 70%)', 'polygon(0 30%,70% 0,100% 60%,40% 100%)'];

function rnd(i: number, k: number) { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); }

export function SmallStage({ items, recent, diary, vars, img, title, subtitle, nav, starRef }: {
  items: SmItem[]; recent: RecentRow[]; diary: DiaryRow[]; vars: React.CSSProperties; img: string | null | undefined;
  title: string; subtitle: string; nav: (href: string) => void; starRef: React.RefObject<SVGGElement | null>;
}) {
  const [open, setOpen] = useState(false);
  const [shards, setShards] = useState(0);
  const [warp, setWarp] = useState(false);
  const [tab, setTab] = useState<'recent' | 'diary'>('recent');
  const [pos, setPos] = useState(0);
  const [box, setBox] = useState({ w: 360, h: 300 });
  const sceneRef = useRef<HTMLDivElement>(null);
  const wheelRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLElement>(null);
  const tgt = useRef(0);
  const cur = useRef(0);
  const drag = useRef<{ y: number; p: number; moved: boolean } | null>(null);
  const N = items.length;

  // 첫 장면 → 잠시 뒤 저절로 열린다(파편이 흩어지며) — 원판을 누르면 다시 닫고 열 수 있다
  const toggle = (to?: boolean) => setOpen(o => { const n = to ?? !o; if (n && !o) setShards(k => k + 1); return n; });
  useEffect(() => { const t = setTimeout(() => toggle(true), 1500); return () => clearTimeout(t); }, []);
  useEffect(() => { if (!shards) return; const t = setTimeout(() => setShards(0), 1400); return () => clearTimeout(t); }, [shards]);

  // 휠(둥근 호) 크기 측정 + 뮤직 플레이어를 이 영역 오른쪽 아래에 둔다
  useEffect(() => {
    const root = document.documentElement;
    const m = () => {
      const w = wheelRef.current?.getBoundingClientRect(); if (w) setBox({ w: w.width, h: w.height });
      const s = sceneRef.current?.getBoundingClientRect();
      if (s) { root.style.setProperty('--ms-vb', `${s.bottom}px`); root.style.setProperty('--ms-vr', `${s.right}px`); }
    };
    m();
    const ro = new ResizeObserver(m);
    if (sceneRef.current) ro.observe(sceneRef.current);
    const t = setTimeout(m, 300);
    return () => { ro.disconnect(); clearTimeout(t); root.style.removeProperty('--ms-vb'); root.style.removeProperty('--ms-vr'); };
  }, []);

  // 휠이 부드럽게 목표 위치로 따라간다
  useEffect(() => {
    let id = 0;
    const loop = () => {
      const d = tgt.current - cur.current;
      if (Math.abs(d) > 0.0008) { cur.current += d * (drag.current ? 0.5 : 0.16); setPos(cur.current); }
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, []);

  const ITEM_PX = 50;
  const down = (e: React.PointerEvent) => { drag.current = { y: e.clientY, p: tgt.current, moved: false }; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); };
  const move = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return;
    const dy = e.clientY - d.y; if (Math.abs(dy) > 6) d.moved = true;
    tgt.current = Math.max(-0.4, Math.min(N - 0.6, d.p - dy / ITEM_PX));
  };
  const up = () => { if (!drag.current) return; tgt.current = Math.max(0, Math.min(N - 1, Math.round(tgt.current))); setTimeout(() => { drag.current = null; }, 0); };
  const wheel = (e: React.WheelEvent) => { tgt.current = Math.max(0, Math.min(N - 1, Math.round(tgt.current + Math.sign(e.deltaY)))); };

  // 별밭이 손가락(마우스)을 따라 아주 조금 움직인다
  const para = (e: React.PointerEvent) => {
    const s = stageRef.current; if (!s) return;
    s.style.setProperty('--px', String((e.clientX / innerWidth - .5) * 2));
    s.style.setProperty('--py', String((e.clientY / innerHeight - .5) * 2));
  };

  const go = (href: string) => { setWarp(true); setTimeout(() => nav(href), 380); };
  const idx = Math.max(0, Math.min(N - 1, Math.round(pos)));
  const curItem = items[idx];

  const shardList = useMemo(() => Array.from({ length: 30 }, (_, i) => {
    const a = (i / 30) * Math.PI * 2 + rnd(i, 1) * .6, dist = 110 + rnd(i, 2) * 190, s = 12 + rnd(i, 3) * 34;
    return { dx: Math.cos(a) * dist, dy: Math.sin(a) * dist, r: (rnd(i, 4) - .5) * 720, s, d: rnd(i, 5) * .12, p: POLYS[i % 3], l: 40 + rnd(i, 6) * 55 };
  }), []);

  const R = box.w * 0.9, cx = box.w * 1.02, cy = box.h / 2, STEP = 11.5;
  const place = (i: number) => {
    const d = i - pos, th = (d * STEP * Math.PI) / 180;
    return { d, x: cx - R * Math.cos(th), y: cy + R * Math.sin(th), ang: d * STEP };
  };

  return (
    <section ref={stageRef} className={`sm-stage${open ? ' open' : ''}${warp ? ' warp' : ''}`} style={vars} onPointerMove={para} aria-label="메뉴">
      <div className="sm-stars" aria-hidden="true">
        {CROSSES.map(([x, y, s, dl], i) => (
          <svg key={i} className="sm-x" viewBox="-14 -14 28 28" style={{ left: `${x}%`, top: `${y}%`, width: s, height: s, animationDelay: `${dl}s` }}><path d={CROSS_D} /></svg>
        ))}
      </div>

      <div className="sm-zod" aria-hidden="true">{ZODIAC.map((g, i) => <span key={i}>{g}</span>)}</div>

      <div className="sm-scene" ref={sceneRef}>
        {/* 둥근 원판(시계판) — 인트로의 원·별자리·행성에 눈금과 글자 고리를 더했다. 누르면 닫고 열린다 */}
        <button type="button" className="sm-dial" onClick={() => toggle()} aria-label="메뉴 열고 닫기">
          <svg className="sm-d-rings" viewBox="300 20 680 680" aria-hidden="true">
            {INTRO_RINGS.filter(c => c.cls !== 'dash').map(c => <circle key={c.r} cx="640" cy="360" r={c.r} className={c.cls} />)}
            <g className="sm-spin slow">{INTRO_RINGS.filter(c => c.cls === 'dash').map(c => <circle key={c.r} cx="640" cy="360" r={c.r} className="dash" />)}</g>
            <g className="sm-spin cons">{INTRO_CONS.map((d, i) => <polyline key={i} points={d} />)}</g>
            <defs><path id="smTxt" d="M640 360 m-205 0 a205 205 0 1 1 410 0 a205 205 0 1 1 -410 0" /></defs>
            <g className="sm-spin rev"><text className="sm-ring-t"><textPath href="#smTxt">{`${subtitle || title} · ${title} · ${subtitle || title} · ${title} · `.toUpperCase()}</textPath></text></g>
            <g className="sparks">{INTRO_SPARKS.map(([x, y, r], i) => <path key={i} className="sp" d={introSparkle(x, y, r * 2)} />)}</g>
          </svg>
          <span className="sm-halo" />
          {img && <span className="sm-art" style={{ backgroundImage: `url("${img}")` }} />}
          <span className="sm-core"><svg viewBox="-100 -100 200 200"><g ref={starRef}><path fillRule="evenodd" transform="rotate(-32)" d={STAR_D} /></g></svg></span>
        </button>
        {!open && <div className="sm-hint">TAP TO OPEN</div>}
        {shards > 0 && (
          <div className="sm-shards" key={shards} aria-hidden="true">
            {shardList.map((s, i) => (
              <i key={i} style={{ ['--dx' as string]: `${s.dx}px`, ['--dy' as string]: `${s.dy}px`, ['--r' as string]: `${s.r}deg`, width: s.s, height: s.s * 1.2, clipPath: s.p, animationDelay: `${s.d}s`, background: `linear-gradient(135deg,color-mix(in srgb,var(--is-fg) ${s.l}%,#fff),color-mix(in srgb,var(--is-ac) 60%,transparent))` }} />
            ))}
          </div>
        )}

        {/* 둥근 호를 따라 늘어선 메뉴 — 위아래로 끌어 돌린다. 가운데(가장 왼쪽으로 튀어나온) 항목이 선택됨 */}
        <div className="sm-wheel" ref={wheelRef} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onWheel={wheel}>
          <svg className="sm-arc" width={box.w} height={box.h} aria-hidden="true"><circle cx={cx} cy={cy} r={R} /><circle cx={cx} cy={cy} r={R + 16} className="o" /></svg>
          {items.map((it, i) => {
            const p = place(i); const a = Math.abs(p.d); if (a > 3.6) return null;
            const on = a < .5;
            return (
              <React.Fragment key={it.key}>
                <i className={`sm-dot${on ? ' on' : ''}`} style={{ transform: `translate(${p.x - 5}px,${p.y - 5}px)`, opacity: Math.max(0, 1 - a * .26) }} />
                <button type="button" className={`sm-it${on ? ' on' : ''}`} tabIndex={on ? 0 : -1}
                  style={{ transform: `translate(${p.x + 16}px,${p.y}px) translateY(-50%) rotate(${p.ang * .5}deg) scale(${1 - Math.min(a, 3) * .13})`, opacity: Math.max(0, 1 - a * .27) }}
                  onClick={() => { if (drag.current?.moved) return; if (!on) { tgt.current = i; return; } const h = it.href ?? it.children?.[0]?.href; if (h) go(h); }}>
                  <em>{it.num}</em><b>{it.label}</b>
                </button>
              </React.Fragment>
            );
          })}
        </div>
        {curItem?.children && open && (
          <div className="sm-subs" key={curItem.key}>
            {curItem.children.map(c => <button type="button" key={c.href} onClick={() => go(c.href)}>{c.label}</button>)}
          </div>
        )}
      </div>

      <div className="sm-card">
        <div className="ms-tabs">
          <button type="button" className={tab === 'recent' ? 'on' : ''} onClick={() => setTab('recent')}>RECENT ENTRIES</button>
          {diary.length > 0 && <button type="button" className={tab === 'diary' ? 'on' : ''} onClick={() => setTab('diary')}>MOOD DIARY</button>}
        </div>
        <ol className="ms-rows">
          {(tab === 'recent' || diary.length === 0 ? recent.slice(0, 2).map((r, i) => (
            <li key={r.key}><button type="button" onClick={() => go(r.href)}><em>{String(i + 1).padStart(2, '0')}</em><span>{r.title}</span><i>{r.where} · {r.date.slice(5, 10).replace('-', '.')}</i></button></li>
          )) : diary.slice(0, 2).map(r => (
            <li key={r.key}><button type="button" onClick={() => go(r.href)}><em className="mood" style={{ background: `color-mix(in srgb, ${r.color} 22%, transparent)`, color: r.color }}>{r.icon}</em><span>{r.title}</span><i>{r.mood ? `${r.mood} · ` : ''}{r.date.slice(5, 10).replace('-', '.')}</i></button></li>
          )))}
          {(tab === 'recent' || diary.length === 0) && recent.length === 0 && <li className="ms-empty">새 글이 없습니다</li>}
        </ol>
      </div>
      <div className="sm-foot">{title.toUpperCase()}</div>
    </section>
  );
}
