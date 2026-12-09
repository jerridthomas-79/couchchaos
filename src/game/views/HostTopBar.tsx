import { CountdownRing } from '../../components/Countdown';

export function HostTopBar({ title, sub, deadline, totalMs }: { title: string; sub: string; deadline: number | null; totalMs: number }) {
  return (
    <div class="topbar">
      <div>
        <div class="topbar-title">{title}</div>
        <div class="topbar-sub">{sub}</div>
      </div>
      <CountdownRing deadline={deadline} totalMs={totalMs} />
    </div>
  );
}
