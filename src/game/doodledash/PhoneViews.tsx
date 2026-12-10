import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { AssetImg } from '../../components/AssetImg';
import type { PhoneController } from '../../phone/phoneController';
import type { PlayerPublic } from '../../net/protocol';
import { BluffVote, BluffWrite, Waiting } from '../shared/BluffPhoneViews';
import type { DoodlePublic } from '../types';
import { DOODLE_MAX_CHARS, DOODLE_POINTS } from './host';

const REJECT_TEXT = {
  truth: 'That’s the real title! Shh… write a fake one.',
  rude: 'Keep it family-friendly! Try another.',
  empty: 'Type a fake title first.',
};

export function DoodlePhonePlay({ ctl, r, me, players, stepKey, deadline }: {
  ctl: PhoneController; r: DoodlePublic; me: PlayerPublic; players: PlayerPublic[]; stepKey: string; deadline: number | null;
}) {
  if (r.stage === 'draw') return <DrawPad ctl={ctl} r={r} me={me} players={players} stepKey={stepKey} deadline={deadline} />;
  const others = players.filter((p) => p.id !== r.artistId);
  if (r.artistId === me.id)
    return (
      <Waiting
        locked={r.locked}
        players={others}
        big="🎨"
        title={r.stage === 'title' ? 'Your drawing is on the TV!' : 'They’re guessing your drawing…'}
        note={r.stage === 'title' ? 'Everyone is making up fake titles for it. Shh!' : `+${DOODLE_POINTS.artistPerCorrect} for each player who finds your real prompt`}
      />
    );
  if (r.stage === 'vote')
    return <BluffVote ctl={ctl} game="doodledash" item={r.item} r={r} me={me} players={others} stepKey={stepKey} tag="Which is the real title?" />;
  return (
    <BluffWrite
      ctl={ctl} game="doodledash" item={r.item} stage="title" r={r} me={me} players={others} stepKey={stepKey} deadline={deadline}
      tag="Write a fake title" placeholder="A title that could fit…" button="Lock in my title" lockedTitle="Title locked in!" rejectText={REJECT_TEXT}
    >
      <p class="fo-ph-fact">What is the drawing on the TV? Make up a title that fools everyone.</p>
    </BluffWrite>
  );
}

// ---------------- drawing ----------------
const SIZE = 480; // canvas pixels (square); the TV scales it up
const COLORS = [
  { id: 'ink', color: '#1B1530', label: 'Black' },
  { id: 'pink', color: '#FF4F9A', label: 'Pink' },
  { id: 'sky', color: '#3FA9F5', label: 'Blue' },
];
const PAPER = '#FFF4E0';
const PEN = 9;
const ERASER = 34;

interface Stroke {
  color: string;
  width: number;
  pts: number[]; // x0, y0, x1, y1, …
}

function paint(g: CanvasRenderingContext2D, strokes: Stroke[]) {
  g.fillStyle = PAPER;
  g.fillRect(0, 0, SIZE, SIZE);
  for (const s of strokes) drawStroke(g, s, 0);
}
function drawStroke(g: CanvasRenderingContext2D, s: Stroke, from: number) {
  g.strokeStyle = g.fillStyle = s.color;
  g.lineWidth = s.width;
  g.lineCap = g.lineJoin = 'round';
  const p = s.pts;
  if (p.length === 2) {
    g.beginPath();
    g.arc(p[0], p[1], s.width / 2, 0, Math.PI * 2);
    g.fill();
    return;
  }
  g.beginPath();
  const i0 = Math.max(0, from - 2);
  g.moveTo(p[i0], p[i0 + 1]);
  for (let i = i0 + 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
  g.stroke();
}

/** PNG of the drawing, shrunk if needed to stay under the size limit. */
function exportPng(canvas: HTMLCanvasElement) {
  let url = canvas.toDataURL('image/png');
  for (const size of [360, 260]) {
    if (url.length <= DOODLE_MAX_CHARS * 0.85) break;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    c.getContext('2d')!.drawImage(canvas, 0, 0, size, size);
    url = c.toDataURL('image/png');
  }
  return url;
}

function DrawPad({ ctl, r, me, players, stepKey, deadline }: {
  ctl: PhoneController; r: DoodlePublic; me: PlayerPublic; players: PlayerPublic[]; stepKey: string; deadline: number | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const strokes = useRef<Stroke[]>([]);
  const current = useRef<Stroke | null>(null);
  const [tool, setTool] = useState('ink');
  const [count, setCount] = useState(0); // strokes drawn (for enabling buttons)
  const [px, setPx] = useState(300);
  const prompt = r.prompts[me.id];
  const locked = r.locked.includes(me.id) || ctl.v.submittedFor === stepKey;

  // Fit the square canvas into whatever space is left on screen.
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const fit = () => setPx(Math.floor(Math.min(el.clientWidth, el.clientHeight)));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [locked]);

  useEffect(() => {
    const g = canvasRef.current?.getContext('2d');
    if (g) paint(g, strokes.current);
  }, [locked]);

  const send = (auto = false) => {
    if (!canvasRef.current || !strokes.current.length) return;
    ctl.submit('doodledash', r.item, { stage: 'draw', image: exportPng(canvasRef.current) }, auto);
  };

  // Time's up: hand in whatever is on the canvas.
  useEffect(() => {
    if (deadline === null || locked) return;
    const t = setTimeout(() => send(true), Math.max(0, deadline - Date.now() - 300));
    return () => clearTimeout(t);
  }, [deadline, locked, stepKey]);

  if (locked)
    return <Waiting locked={r.locked} players={players} big="🖍️" title="Masterpiece sent!" />;

  const point = (e: PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return [Math.round(((e.clientX - rect.left) / rect.width) * SIZE), Math.round(((e.clientY - rect.top) / rect.height) * SIZE)];
  };
  const down = (e: PointerEvent) => {
    e.preventDefault();
    canvasRef.current!.setPointerCapture(e.pointerId);
    const eraser = tool === 'eraser';
    current.current = { color: eraser ? PAPER : COLORS.find((c) => c.id === tool)!.color, width: eraser ? ERASER : PEN, pts: point(e) };
    drawStroke(canvasRef.current!.getContext('2d')!, current.current, 0);
  };
  const move = (e: PointerEvent) => {
    const s = current.current;
    if (!s) return;
    e.preventDefault();
    const [x, y] = point(e);
    const n = s.pts.length;
    if (Math.abs(x - s.pts[n - 2]) + Math.abs(y - s.pts[n - 1]) < 2) return;
    s.pts.push(x, y);
    drawStroke(canvasRef.current!.getContext('2d')!, s, s.pts.length - 2);
  };
  const up = () => {
    if (!current.current) return;
    strokes.current.push(current.current);
    current.current = null;
    setCount(strokes.current.length);
  };
  const undo = () => {
    strokes.current.pop();
    setCount(strokes.current.length);
    paint(canvasRef.current!.getContext('2d')!, strokes.current);
  };

  return (
    <div class="ph-stack dd-draw">
      <div class="dd-prompt">
        <span>Draw (secretly!)</span>
        <b>{prompt ?? '…'}</b>
      </div>
      <div class="dd-canvas-wrap" ref={wrapRef}>
        <canvas
          ref={canvasRef}
          width={SIZE}
          height={SIZE}
          class="dd-canvas"
          style={{ width: `${px}px`, height: `${px}px` }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        />
      </div>
      <div class="dd-tools">
        {COLORS.map((c) => (
          <button class={`dd-tool ${tool === c.id ? 'on' : ''}`} key={c.id} onClick={() => setTool(c.id)} aria-label={c.label}>
            <i style={{ background: c.color }} />
          </button>
        ))}
        <button class={`dd-tool ${tool === 'eraser' ? 'on' : ''}`} onClick={() => setTool('eraser')} aria-label="Eraser">
          <i class="dd-eraser" />
        </button>
        <button class="dd-tool" onClick={undo} disabled={!count} aria-label="Undo">↶</button>
      </div>
      <button class="btn btn-big" disabled={!count} onClick={() => send()}>I’m done!</button>
    </div>
  );
}

export function DoodlePhoneReveal({ r, me }: { r: DoodlePublic; me: PlayerPublic }) {
  const rev = r.reveal;
  if (!rev) return null;
  if (rev.empty) return <div class="ph-stack ph-result"><h1 class="ph-title">No drawings this time!</h1></div>;
  const pts = rev.points[me.id] ?? 0;
  const lines: string[] = [];
  if (r.artistId === me.id) {
    const n = rev.options.find((o) => o.truth)?.voters.length ?? 0;
    lines.push(n ? `${n} ${n === 1 ? 'player' : 'players'} guessed your drawing!` : 'Nobody guessed your drawing');
  } else {
    const picked = rev.options.find((o) => o.voters.includes(me.id));
    const mine = rev.options.find((o) => o.authors.includes(me.id));
    if (picked?.truth) lines.push('You found the real title!');
    else if (picked) lines.push(`You fell for “${picked.text}”`);
    if (mine) lines.push(mine.voters.length ? `Your title fooled ${mine.voters.length}!` : 'Your title fooled nobody');
  }
  return (
    <div class="ph-stack ph-result">
      <p class="ph-note">The real title was</p>
      <div class="fo-ph-mine truth">{rev.answer}</div>
      {lines.map((l) => (
        <p class="ph-note" key={l}>{l}</p>
      ))}
      <h1 class={`ph-title ${pts ? 'win' : ''}`}>{pts ? `+${pts}!` : 'No points this time'}</h1>
      <AssetImg id={me.avatar} alt="" class="ph-result-avatar" />
    </div>
  );
}
