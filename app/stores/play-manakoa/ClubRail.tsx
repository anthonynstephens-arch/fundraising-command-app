'use client'
// Adapted from dhxwhy's Product Rail Gallery. Purchases use the club's existing product dialog.
import * as React from 'react'
import type { StoreProduct } from '@/lib/public/storefront'
import { FloatingProductImage } from '@/components/storefront/FloatingProductImage'
import {useBack} from '@/components/storefront/PlayerBar'
import ReleaseBadge from '@/components/storefront/ReleaseBadge'
import {remaining} from '@/lib/manakoa/releases'
import SalePrice from '@/components/storefront/SalePrice'
import './rail.css'

// Nine views at 10-degree intervals from the matching SanMar GLB.
// Limit to the verified catalog garment, fit and color. No GLB download on the shopper's device.
const models:Record<string,[string,string]>={
 '10797679247653':['White',"DV7299_White"],'10797683474725':['Black',"DV7299_Black"],
 '10797689864485':['White','PC55_White'],'10876344664357':['Black','DV7299_Black'],
 '10876373270821':['Anthracite','NKDR1499_Anthracite'],'10876338929957':['Black','NKHQ4550_Black'],
 '10878019535141':['Black','SF500_Black']
}
function railModel(p:StoreProduct){
 const match=models[p.id], variant=p.variants.find(v=>v.available)
 if(!match||!variant)return null
 const fit=variant.selectedOptions.find(o=>/^fit$/i.test(o.name))?.value
 return (!fit||fit==="Men's"||fit==='Unisex')&&variant.selectedOptions.some(o=>/^colou?r$/i.test(o.name)&&o.value===match[0])?match[1]:null
}
const featured = {
  volleyball: ['10797679247653','10894241726757','10920645853477','10894241104165','10879897043237','10797683474725','10797689864485','10920666824997'],
  'flag-football': ['10876344664357','10876475277605','10876373270821','10880415531301','10876472230181','10876338929957','10879897043237','10878019535141']
}
type Props = {products: StoreProduct[], club: keyof typeof featured, select:(item:StoreProduct)=>void}
export default function ClubRail({products,club,select}:Props){
  const items=React.useMemo(()=>{
    const available=products.filter(p=>remaining(p.release)>0 && p.available && p.images[0]?.url && p.variants.some(v=>v.available))
    const picks=featured[club].flatMap(id=>available.filter(p=>p.id===id))
    const extras=available.filter(p=>!picks.includes(p)&&/\b(tee|shirt|hoodie|sweatshirt|crewneck|long sleeve)\b/i.test(p.title))
    return [...picks,...extras].slice(0,8)
  },[products,club])
  return items.length>=3 ? <Rail club={club} key={items.map(p=>p.id).join('-')} items={items} select={select}/> : null
}
const VB_W = 200;
const VB_H = 310;
const ASPECT = VB_W / VB_H;


const REST = -70;
const GAP = 0.035;
const MAX_H = 400;
const MIN_WIDE_H = 200;
const CAROUSEL_H = 340;
function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function Defs({ uid }: { uid: string }) {
  return (
    <svg aria-hidden="true" width="0" height="0" className="absolute" focusable="false">
      <defs>
        <linearGradient id={`${uid}-chrome`} gradientUnits="userSpaceOnUse" x1="98.5" x2="101.7" y1="0" y2="0">
          <stop offset="0" stopColor="color-mix(in oklab, white 45%, gray)" />
          <stop offset="0.35" stopColor="white" />
          <stop offset="0.78" stopColor="color-mix(in oklab, gray 65%, black)" />
          <stop offset="1" stopColor="color-mix(in oklab, gray 75%, white)" />
        </linearGradient>
      </defs>
    </svg>
  );
}

const HOOK = "M100,36 L100,-0.4 C100,-3.4 102.2,-4.2 103.9,-2.8 C104.9,-2 105.4,-1.2 105.6,-0.2";
const HOOK_HI = "M99.5,30 L99.5,-0.2 C99.5,-2.4 101,-3.2 102.4,-2.6";
const BAR = "M64,47 Q82,37 100,36 Q118,37 136,47";
const BAR_HI = "M65,44.5 Q82,34.5 100,33.5 Q118,34.5 135,44.5";

function Hook({ uid }: { uid: string }) {
  return (
    <>
      <path d={HOOK} fill="none" stroke="black" strokeOpacity="0.28" strokeWidth="3.4" strokeLinecap="round" transform="translate(0.9 1.1)" />
      <path d={HOOK} fill="none" stroke={`url(#${uid}-chrome)`} strokeWidth="2.6" strokeLinecap="round" />
      <path d={HOOK_HI} fill="none" stroke="white" strokeOpacity="0.6" strokeWidth="0.6" strokeLinecap="round" />
      <ellipse cx="105.9" cy="0.6" rx="1.9" ry="0.9" fill="black" fillOpacity="0.4" />
      <rect x="96" y="27" width="8" height="9" rx="2" fill={`url(#${uid}-chrome)`} />
      <rect x="97.2" y="28.2" width="2" height="6.6" rx="1" fill="white" fillOpacity="0.5" />
    </>
  );
}

type Sim = {
  x: number[]; vx: number[]; tx: number[]; px: number[];
  turn: number[]; vturn: number[]; tturn: number[];
  swing: number[]; vswing: number[];
  tag: number[]; vtag: number[];
  drag: number; grab: number; free: number; last: number; raf: number;
};

function emptySim(): Sim {
  return { x: [], vx: [], tx: [], px: [], turn: [], vturn: [], tturn: [], swing: [], vswing: [], tag: [], vtag: [], drag: -1, grab: 0, free: 0, last: 0, raf: 0 };
}

function footprint(h: number, angle: number, sideW = 0.4) {
  const e = clamp(1 - angle / REST, 0, 1);
  const ease = e * e * (3 - 2 * e);
  return h * ASPECT * (sideW + (0.94 - sideW) * ease);
}


function Rail({items,select,club}:{club:Props["club"],items:StoreProduct[],select:Props['select']}) {
  const autoplay=true

  const count = items.length;
  const stageRef = React.useRef(null as HTMLDivElement | null);
  const slots = React.useRef([] as (HTMLButtonElement | null)[]);
  const swings = React.useRef([] as (HTMLSpanElement | null)[]);
  const turns = React.useRef([] as (HTMLSpanElement | null)[]);
  const drapes = React.useRef([] as (HTMLSpanElement | null)[]);
  const sim = React.useRef(emptySim());
  const [size, setSize] = React.useState({ width: 0, h: 300, carousel: false });
  const [active, setActive] = React.useState(0 as number | null);
  const [focusIndex, setFocusIndex] = React.useState(0);
  const [reduced, setReduced] = React.useState(false);
  const [playing, setPlaying] = React.useState(autoplay);
  const pendingOpen = React.useRef(-1);
  const pointer = React.useRef({ id: -1, index: -1, x: 0, y: 0, t: 0, moved: false, kind: "", swipe: 0, lastX: 0, lastT: 0, v: 0 });
  const sideWidths=React.useMemo(()=>items.map(()=>0.4),[items])
  const live = React.useRef({ active: null as number | null, size, reduced, count, carouselIndex: 0, sideWidths });
  live.current = { ...live.current, active, size, reduced, count, sideWidths };

  

  React.useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  React.useEffect(() => { setPlaying(autoplay); }, [autoplay]);

  React.useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const measure = (width: number) => {
      const sideW = live.current.sideWidths.reduce((sum, w) => sum + w, 0) / Math.max(1, live.current.sideWidths.length);
      const restK = footprint(1, REST, sideW) + GAP;
      const activeK = footprint(1, 0, sideW) + GAP;
      const fit = (width - 24) / (count * restK + (activeK - restK));
      const carousel = fit < MIN_WIDE_H;
      const h = carousel ? Math.min(CAROUSEL_H, Math.max(220, width * 0.86)) : Math.min(MAX_H, fit);
      setSize((old) => (Math.abs(old.width - width) < 0.5 && old.carousel === carousel && Math.abs(old.h - h) < 0.5 ? old : { width, h: Math.round(h), carousel }));
    };
    measure(stage.clientWidth);
    const observer = new ResizeObserver((entries) => { const box = entries[0]; if (box) measure(box.contentRect.width); });
    observer.observe(stage);
    return () => observer.disconnect();
  }, [count]);

  const targets = React.useCallback((h: number, width: number, carousel: boolean, front: number | null) => {
    const feet = items.map((_, i) => footprint(h, i === front ? 0 : REST, sideWidths[i]) + h * GAP);
    if (carousel) {
      const centre = front ?? 0;
      const xs = feet.map(() => 0);
      xs[centre] = width / 2;
      for (let i = centre + 1; i < feet.length; i++) xs[i] = (xs[i - 1] ?? 0) + ((feet[i - 1] ?? 0) + (feet[i] ?? 0)) / 2;
      for (let i = centre - 1; i >= 0; i--) xs[i] = (xs[i + 1] ?? 0) - ((feet[i + 1] ?? 0) + (feet[i] ?? 0)) / 2;
      return xs;
    }
    const total = feet.reduce((sum, f) => sum + f, 0);
    let cursor = (width - total) / 2;
    return feet.map((f) => { const x = cursor + f / 2; cursor += f; return x; });
  }, [items, sideWidths]);

  const paint = React.useCallback((i: number) => {
    const s = sim.current;
    const { h } = live.current.size;
    const w = h * ASPECT;
    const slot = slots.current[i];
    if (!slot) return;
    const angle = s.turn[i] ?? REST;
    const swing = s.swing[i] ?? 0;
    slot.style.transform = `translate3d(${((s.x[i] ?? 0) - w / 2).toFixed(2)}px,0,0)`;
    const sw = swings.current[i];
    if (sw) sw.style.transform = `rotate(${swing.toFixed(3)}deg)`;
    const tu = turns.current[i];
    if (tu) {
      const side=clamp((Math.abs(angle)-42)/22,0,1)
      tu.style.setProperty('--side',side.toFixed(3))
      tu.style.setProperty('--rack-angle',angle.toFixed(2)+'deg')
    }
    const lag = clamp(-(s.vswing[i] ?? 0) * 0.018, -5, 5);
    const dr = drapes.current[i];
    if (dr) dr.style.setProperty("--drape", `${lag.toFixed(3)}deg`);
  }, []);

  const step = React.useCallback((now: number) => {
    const s = sim.current;
    const n = live.current.count;
    const dt = s.last ? Math.min(0.034, (now - s.last) / 1000) : 1 / 60;
    s.last = now;
    const { h, width, carousel } = live.current.size;
    let busy = false;
    const sub = 2;
    const sdt = dt / sub;
    for (let k = 0; k < sub; k++) {
      for (let i = 0; i < n; i++) {
        const before = s.vx[i] ?? 0;
        if (i !== s.drag) {
          const restoring = now > s.free;
          const stiff = restoring ? 130 : 0;
          const damp = restoring ? 2 * Math.sqrt(130) * 0.86 : 3.2;
          const ax = -stiff * ((s.x[i] ?? 0) - (s.tx[i] ?? 0)) - damp * before;
          s.vx[i] = before + ax * sdt;
          s.x[i] = (s.x[i] ?? 0) + (s.vx[i] ?? 0) * sdt;
        }
        const accel = ((s.vx[i] ?? 0) - before) / sdt;
        const ta = -150 * ((s.turn[i] ?? 0) - (s.tturn[i] ?? 0)) - 2 * Math.sqrt(150) * 0.78 * (s.vturn[i] ?? 0);
        s.vturn[i] = (s.vturn[i] ?? 0) + ta * sdt;
        s.turn[i] = (s.turn[i] ?? 0) + (s.vturn[i] ?? 0) * sdt;
        const sa = -24 * (s.swing[i] ?? 0) - 2.1 * (s.vswing[i] ?? 0) - clamp(accel, -6000, 6000) * 0.0045;
        s.vswing[i] = (s.vswing[i] ?? 0) + sa * sdt;
        s.swing[i] = clamp((s.swing[i] ?? 0) + (s.vswing[i] ?? 0) * sdt, -12, 12);
        const tagA = -46 * ((s.tag[i] ?? 0) - (s.swing[i] ?? 0) * 0.6) - 3.4 * (s.vtag[i] ?? 0) - (s.vswing[i] ?? 0) * 0.9;
        s.vtag[i] = (s.vtag[i] ?? 0) + tagA * sdt;
        s.tag[i] = clamp((s.tag[i] ?? 0) + (s.vtag[i] ?? 0) * sdt, -30, 30);
      }
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < n - 1; i++) {
          const a = s.x[i] ?? 0;
          const b = s.x[i + 1] ?? 0;
          const minGap = (footprint(h, s.turn[i] ?? REST, live.current.sideWidths[i]) + footprint(h, s.turn[i + 1] ?? REST, live.current.sideWidths[i + 1])) / 2 + h * 0.012;
          const overlap = minGap - (b - a);
          if (overlap <= 0) continue;
          if (i === s.drag) s.x[i + 1] = b + overlap;
          else if (i + 1 === s.drag) s.x[i] = a - overlap;
          else { s.x[i] = a - overlap / 2; s.x[i + 1] = b + overlap / 2; }
          const va = s.vx[i] ?? 0;
          const vb = s.vx[i + 1] ?? 0;
          if (va > vb) {
            const shared = (va + vb) / 2;
            if (i !== s.drag) s.vx[i] = shared;
            if (i + 1 !== s.drag) s.vx[i + 1] = shared;
          }
        }
      }
      if (!carousel && n > 0) {
        const edge = h * 0.06;
        const first = edge + footprint(h, s.turn[0] ?? REST, live.current.sideWidths[0]) / 2;
        const last = width - edge - footprint(h, s.turn[n - 1] ?? REST, live.current.sideWidths[n - 1]) / 2;
        if ((s.x[0] ?? 0) < first) { s.x[0] = first; s.vx[0] = Math.abs(s.vx[0] ?? 0) * 0.3; }
        if ((s.x[n - 1] ?? 0) > last) { s.x[n - 1] = last; s.vx[n - 1] = -Math.abs(s.vx[n - 1] ?? 0) * 0.3; }
      }
    }
    for (let i = 0; i < n; i++) {
      paint(i);
      if (Math.abs((s.vx[i] ?? 0)) > 0.4 || (now > s.free && Math.abs((s.x[i] ?? 0) - (s.tx[i] ?? 0)) > 0.25) || Math.abs((s.turn[i] ?? 0) - (s.tturn[i] ?? 0)) > 0.05 || Math.abs(s.vturn[i] ?? 0) > 0.05 || Math.abs(s.swing[i] ?? 0) > 0.02 || Math.abs(s.vswing[i] ?? 0) > 0.05 || Math.abs((s.tag[i] ?? 0)) > 0.05 || Math.abs(s.vtag[i] ?? 0) > 0.08) busy = true;
    }
    if (s.drag >= 0 || now < s.free) busy = true;
    if (busy) s.raf = requestAnimationFrame(step);
    else {
      s.raf = 0; s.last = 0;
      for (let i = 0; i < n; i++) { if (now > s.free) s.x[i] = s.tx[i] ?? 0; s.swing[i] = 0; s.vswing[i] = 0; s.tag[i] = 0; s.vtag[i] = 0; paint(i); }
    }
  }, [paint]);

  const kick = React.useCallback(() => {
    const s = sim.current;
    if (live.current.reduced) {
      for (let i = 0; i < live.current.count; i++) { s.x[i] = s.tx[i] ?? 0; s.turn[i] = s.tturn[i] ?? REST; s.vx[i] = 0; s.vturn[i] = 0; s.swing[i] = 0; s.vswing[i] = 0; paint(i); }
      return;
    }
    if (!s.raf) { s.last = 0; s.raf = requestAnimationFrame(step); }
  }, [paint, step]);

  const impulse = React.useCallback((i: number, amount: number) => {
    const s = sim.current;
    if (live.current.reduced || i < 0 || i >= live.current.count) return;
    s.vswing[i] = (s.vswing[i] ?? 0) + amount;
    kick();
  }, [kick]);

  React.useLayoutEffect(() => {
    if (!size.width) return;
    const s = sim.current;
    const front = size.carousel ? (active ?? live.current.carouselIndex) : active;
    const xs = targets(size.h, size.width, size.carousel, front);
    const fresh = s.x.length !== count;
    for (let i = 0; i < count; i++) {
      s.tx[i] = (xs[i] ?? 0) + (size.carousel ? pointer.current.swipe : 0);
      s.tturn[i] = i === front ? 0 : REST;
      if (fresh || reduced) {
        s.x[i] = s.tx[i] ?? 0; s.vx[i] = 0; s.px[i] = 0;
        s.turn[i] = s.tturn[i] ?? REST; s.vturn[i] = 0;
        s.swing[i] = s.swing[i] ?? 0; s.vswing[i] = s.vswing[i] ?? 0; s.tag[i] = 0; s.vtag[i] = 0;
      }
    }
    if (fresh) { s.x.length = count; for (let i = 0; i < count; i++) paint(i); }
    kick();
  }, [size, active, count, reduced, targets, paint, kick]);

  const brushed = React.useRef(false);
  React.useEffect(() => {
    if (!size.width || brushed.current || reduced) return;
    brushed.current = true;
    const timers = items.map((_, i) => window.setTimeout(() => impulse(i, 46 - i * 2.5), 120 + i * 55));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [size.width, reduced, items, impulse]);

  React.useEffect(() => () => { cancelAnimationFrame(sim.current.raf); sim.current.raf = 0; }, []);

  const choose = React.useCallback((index: number | null) => {
    setActive((old) => {
      if (old === index) return old;
      if (index !== null) { impulse(index - 1, -30); impulse(index + 1, 30); }
      if (old !== null && old !== index) { impulse(old - 1, 14); impulse(old + 1, -14); }
      if (index !== null) live.current.carouselIndex = index;
      return index;
    });
  }, [impulse]);

  // Only request private artwork for the visible garment while shopping the rail.
  const [visible,setVisible]=React.useState(false)
  React.useEffect(()=>{
    const stage=stageRef.current
    if(!stage)return
    if(!window.IntersectionObserver){setVisible(true);return}
    const observer=new IntersectionObserver(([entry])=>setVisible(entry.isIntersecting))
    observer.observe(stage)
    return ()=>observer.disconnect()
  },[])
  const index=active??live.current.carouselIndex
  const item=items[index]
  const {player}=useBack(!!item.playerBackEligible)
  const variant=item.variants.find(v=>v.available)
  const url=visible && player && variant ? window.location.origin+'/stores/play-manakoa/'+club+'/back-preview/'+variant.id+'.webp?personal=1' : ''
  const identity=url && player ? player.id+'-'+url : ''
  const [loaded,setLoaded]=React.useState('')
  const [turned,setTurned]=React.useState<string|null>(null)
  const ready=!!identity && loaded===identity
  const rear=ready && turned===identity
  const interval=identity?7800:4300
  React.useLayoutEffect(()=>{setLoaded('');setTurned(null)},[identity])
  React.useEffect(()=>{
    if(!ready||!playing||reduced)return
    const show=setTimeout(()=>setTurned(identity),1550)
    const hide=setTimeout(()=>setTurned(''),4500)
    return ()=>{clearTimeout(show);clearTimeout(hide)}
  },[ready,playing,reduced,identity])
  const stop = React.useCallback(() => setPlaying(false), []);

  React.useEffect(() => {
    if (!visible || !playing || reduced || count === 0 || !size.width) return;
    const first = window.setTimeout(function advance() {
      const current = live.current.active;
      choose(current === null ? 0 : (current + 1) % live.current.count);
      timer = window.setTimeout(advance, interval);
    }, ready ? 5900 : interval);
    let timer = first;
    return () => window.clearTimeout(timer);
  }, [visible, playing, reduced, count, interval, size.width, choose, active, ready]);

  function nearest(clientX: number, clientY: number) {
    const stage = stageRef.current;
    if (!stage) return null;
    const box = stage.getBoundingClientRect();
    const x = clientX - box.left;
    const y = clientY - box.top;
    const { h } = live.current.size;
    if (y < 0 || y > h + 46) return null;
    const s = sim.current;
    let best = null as number | null;
    let distance = Infinity;
    for (let i = 0; i < live.current.count; i++) {
      const half = footprint(h, s.turn[i] ?? REST, live.current.sideWidths[i]) / 2 + 4;
      const d = Math.abs(x - (s.x[i] ?? 0));
      if (d < half && d < distance) { best = i; distance = d; }
    }
    return best;
  }

  const onPointerMove = (event: React.PointerEvent) => {
    const p = pointer.current;
    const s = sim.current;
    const stage = stageRef.current;
    if (p.id === event.pointerId && stage) {
      const dx = event.clientX - p.x;
      const now = performance.now();
      if (!p.moved && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(event.clientY - p.y)) {
        p.moved = true;
        stop();
        if (stage.isConnected) stage.setPointerCapture(event.pointerId);
        if (!live.current.size.carousel && p.index >= 0) {
          s.drag = p.index;
          s.grab = (event.clientX - stage.getBoundingClientRect().left) - (s.x[p.index] ?? 0);
        }
      }
      if (p.moved) {
        const v = (event.clientX - p.lastX) / Math.max(1, now - p.lastT);
        p.v = p.v * 0.6 + v * 0.4;
        p.lastX = event.clientX; p.lastT = now;
        if (s.drag >= 0) {
          const x = event.clientX - stage.getBoundingClientRect().left - s.grab;
          s.vx[s.drag] = p.v * 1000;
          s.x[s.drag] = x;
          s.free = now + 900;
          kick();
        } else if (live.current.size.carousel) {
          p.swipe = dx;
          const xs = targets(live.current.size.h, live.current.size.width, true, live.current.active ?? live.current.carouselIndex);
          for (let i = 0; i < live.current.count; i++) s.tx[i] = (xs[i] ?? 0) + dx;
          kick();
        }
      }
      return;
    }
    if (event.pointerType !== "mouse" || live.current.size.carousel) return;
    const hit = nearest(event.clientX, event.clientY);
    const current = live.current.active;
    if (current !== null && hit !== current) {
      const box = stage?.getBoundingClientRect();
      const keep = box ? Math.abs(event.clientX - box.left - (s.x[current] ?? 0)) < footprint(live.current.size.h, 0) / 2 + 14 : false;
      if (keep && (hit === null || Math.abs(event.clientY - (box?.top ?? 0)) < live.current.size.h + 40)) return;
    }
    if (hit !== null) { stop(); choose(hit); }
  };

  const onPointerDown = (event: React.PointerEvent) => {
    if (event.button !== 0) return;
    const hit = nearest(event.clientX, event.clientY);
    const now = performance.now();
    pendingOpen.current = -1;
    pointer.current = { id: event.pointerId, index: hit ?? -1, x: event.clientX, y: event.clientY, t: now, moved: false, kind: event.pointerType, swipe: 0, lastX: event.clientX, lastT: now, v: 0 };
  };

  const finishPointer = (event: React.PointerEvent, cancelled: boolean) => {
    const p = pointer.current;
    if (p.id !== event.pointerId) return;
    const s = sim.current;
    const stage = stageRef.current;
    if (stage?.hasPointerCapture(event.pointerId)) stage.releasePointerCapture(event.pointerId);
    pointer.current = { ...p, id: -1 };
    if (s.drag >= 0) {
      s.drag = -1;
      s.free = performance.now() + 700;
      kick();
      return;
    }
    if (p.moved && live.current.size.carousel) {
      const dx = event.clientX - p.x;
      const current = live.current.active ?? live.current.carouselIndex;
      const step = Math.abs(dx) > 40 || Math.abs(p.v) > 0.45 ? (dx < 0 ? 1 : -1) : 0;
      pointer.current.swipe = 0;
      choose(clamp(current + step, 0, live.current.count - 1));
      for (let i = 0; i < live.current.count; i++) impulse(i, clamp(-p.v * 22, -30, 30));
      return;
    }
    if (cancelled || p.moved || p.index < 0) return;
    stop();
    const touch = p.kind !== "mouse";
    if (touch && live.current.active !== p.index) choose(p.index);
    else pendingOpen.current = p.index;
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    const keys = ["ArrowRight", "ArrowLeft", "Home", "End"];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    stop();
    const from = active ?? focusIndex;
    const next = event.key === "Home" ? 0 : event.key === "End" ? count - 1 : clamp(from + (event.key === "ArrowRight" ? 1 : -1), 0, count - 1);
    setFocusIndex(next);
    choose(next);
    slots.current[next]?.focus({ preventScroll: true });
  };


  const stepBy=(delta:number)=>{stop();choose((index+delta+count)%count)}
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, "")
  const h=size.h, boxW=h*ASPECT, railY=Math.round(h*.07)+10
  return <section className="mk-rail" aria-label="Featured apparel" data-mode={size.carousel?'carousel':'rail'}>

    <Defs uid={uid}/>
    <div className="mr-top"><strong>On the rack</strong><ReleaseBadge release={item.release}/>
      {!reduced&&<button type="button" onClick={()=>setPlaying(!playing)}>{playing?'Pause':'Play'}</button>}
    </div>
    <div className="mr-stage" ref={stageRef} style={{height:railY+h*.96}} role="group" aria-label="Browse garments"
        onPointerMove={onPointerMove}
        onPointerDown={onPointerDown}
        onPointerUp={(event) => finishPointer(event, false)}
        onPointerCancel={(event) => finishPointer(event, true)}
        onKeyDown={onKeyDown}>


      <div className="mr-bar" style={{top:railY}}/>
      {items.map((p,i)=>{
        const model=railModel(p)
        return <button key={p.id} type="button" data-garment={i}
        ref={node=>{slots.current[i]=node}} tabIndex={i===index?0:-1}
        aria-label={'View '+p.title} aria-haspopup="dialog"
        style={{top:railY-4*h/VB_H,width:boxW,height:h,zIndex:index===i?30:10+i}}
        onFocus={()=>{if(pointer.current.id<0){stop();choose(i)}}}
        onClick={event=>{
          const hit=event.detail===0?i:pendingOpen.current
          pendingOpen.current=-1
          if(hit>=0){stop();choose(hit);select(items[hit])}
        }}>
        <span ref={node=>{swings.current[i]=node}} style={{transformOrigin:'50% 1.3%'}}>
          <span ref={node=>{turns.current[i]=node}} data-turn="">
            <svg className="mr-hanger" aria-hidden="true" viewBox="0 0 200 310">
              <path d={BAR} fill="none" stroke="#322a42" strokeWidth="9" strokeLinecap="round"/>
              <path d={BAR_HI} fill="none" stroke="#716785" strokeWidth="1.5"/>
              <Hook uid={uid}/>
            </svg>
            <span className="mr-photo" data-model={model||undefined} ref={node=>{drapes.current[i]=node}}>
              <span className="mr-pivot"><span className="mr-flip" data-rear={index===i&&ready&&turned!==null?rear:undefined}>
                <span className="mr-face"><FloatingProductImage alignCollar image={p.images[0]} title={p.title}/></span>
                {index===i&&identity&&<span key={identity} className="mr-face mr-back"
                    data-preview="personal"
                    onLoadCapture={e=>{
                      const target=e.target as HTMLImageElement
                      if(target.naturalWidth && target.isConnected)setLoaded(identity)
                    }}>
                  <FloatingProductImage alignCollar threshold={250} image={{url,altText:'Assigned player graphic on upper back',width:1200,height:1440}} title={p.title}/>
                </span>}
              </span>
              </span>
              {model&&<span className="mr-model" aria-hidden="true" style={{backgroundImage:'url(/brand/manakoa/rail/'+model+'.webp)',filter:model.includes('White')?'brightness(.96)':model.includes('Anthracite')?'brightness(.43)':'brightness(.65)'}}/>}
            </span>
          </span>
        </span>
      </button>})}
    </div>
    {identity&&<div className="mr-preview">
      {ready?<button type="button" aria-pressed={rear} onClick={()=>{stop();setTurned(rear?'':identity)}}>
        {rear?'Show front':'Show my back'} · Optional +$5 each
      </button>:<span>Player graphic · Optional +$5 each</span>}
    </div>}
    <div className="mr-controls">
      <button type="button" aria-label="Previous garment" onClick={()=>stepBy(-1)}>←</button>
      <button type="button" className="mr-buy" aria-haspopup="dialog" onClick={()=>{stop();select(item)}}>
        <span>{item.title}</span><b><SalePrice product={item}/> · View details</b>
      </button>
      <button type="button" aria-label="Next garment" onClick={()=>stepBy(1)}>→</button>
    </div>
    <div className="mr-progress" aria-hidden="true">{items.map((p,i)=><i key={p.id} data-current={index===i}/>)}</div>
  </section>
}
