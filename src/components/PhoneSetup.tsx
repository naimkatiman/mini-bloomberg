import { useState } from 'react';
import { X } from 'lucide-react';
import qrcode from 'qrcode-generator';
import { useStore } from '../store';
import { DEMO_ONLY, isProxyDown, post } from '../lib/api';

type Setup = { push: string[]; brief: string; ntfy: { server: string; topic: string; url: string } | null };

function Qr({ text }: { text: string }) {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(), cells: string[] = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) cells.push(`M${x},${y}h1v1h-1z`);
  return <svg className="qr" viewBox={`-2 -2 ${n + 4} ${n + 4}`} role="img" aria-label="QR code for your ntfy topic"><rect x={-2} y={-2} width={n + 4} height={n + 4} fill="#fff" /><path d={cells.join('')} fill="#000" /></svg>;
}

/** Turns on the morning brief and price alerts on your phone, in two taps, through the free ntfy app. */
export function PhoneSetup() {
  const open = useStore((s) => s.phoneOpen);
  const set = useStore((s) => s.set);
  const [time, setTime] = useState('08:00');
  const [setup, setSetup] = useState<Setup | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  if (!open) return null;
  const close = () => set({ phoneOpen: false });
  const local = !DEMO_ONLY && !isProxyDown();

  const turnOn = async () => {
    setBusy(true); setMsg('');
    const r = await post<Setup>('push-setup', { brief: time });
    setBusy(false);
    if (!r) return setMsg('Could not reach the local app. Is it still running?');
    setSetup(r); useStore.setState({ push: r.push });
  };
  const test = async () => {
    setBusy(true);
    const r = await fetch('/api/push-test').then((x) => x.json()).catch(() => null);
    setBusy(false);
    setMsg(r?.ok ? 'Sent. It should be on your phone now.' : `Not sent: ${r?.error ?? 'no answer from the local app'}`);
  };

  return (
    <div className="modal-back" onClick={close}>
      <section className="phone" role="dialog" aria-label="Morning brief on your phone" onClick={(e) => e.stopPropagation()}>
        <header><b>Morning brief on your phone</b><button className="icon-btn" aria-label="Close" onClick={close}><X size={16} strokeWidth={1.75} /></button></header>
        {!local && <p>This needs the app running on your computer, because your computer sends the brief. Start it with <code>npx github:naimkatiman/mini-bloomberg</code>, then open this again.</p>}
        {local && !setup && (<>
          <p>Every morning: your watchlist's biggest moves and the next big event. Plus your price alerts the moment they trigger, even with this tab closed.</p>
          <p className="muted">It uses <b>ntfy</b>, a free app with no account. Your computer sends it to a random topic name that only you know.</p>
          <label className="phone-time">Brief at <input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>
          <button className="btn primary" disabled={busy} onClick={turnOn}>{busy ? 'Setting up…' : 'Turn it on'}</button>
        </>)}
        {local && setup && (<>
          {setup.ntfy ? (
            <div className="phone-steps">
              <Qr text={setup.ntfy.url} />
              <ol>
                <li>Install <b>ntfy</b> from the App Store or Google Play.</li>
                <li>In ntfy, tap <b>+</b> and subscribe to <code>{setup.ntfy.topic}</code>, or scan this code.</li>
                <li>Send a test to check it arrives.</li>
              </ol>
            </div>
          ) : <p>Telegram is already set up, so the brief goes there.</p>}
          <p className="muted">Brief every day at {setup.brief} while this app is running. The topic name works like a password, so keep it to yourself.</p>
          {setup.ntfy && (
            <details className="phone-cloud">
              <summary>Want it with your computer off?</summary>
              <p>Your copy of this project on GitHub can send it instead, free, at 08:00 Kuala Lumpur time on weekdays. In the repo, open Settings, then Secrets and variables, then Actions, and add:</p>
              <dl>
                <div><dt>Secret <code>NTFY_TOPIC</code></dt><dd><code>{setup.ntfy.topic}</code> <button className="linkish" onClick={() => navigator.clipboard?.writeText(setup.ntfy!.topic)}>Copy</button></dd></div>
                <div><dt>Variable <code>WATCHLIST</code></dt><dd><code>{useStore.getState().watchlist.join(',')}</code> <button className="linkish" onClick={() => navigator.clipboard?.writeText(useStore.getState().watchlist.join(','))}>Copy</button></dd></div>
              </dl>
            </details>
          )}
          <button className="btn primary" disabled={busy} onClick={test}>{busy ? 'Sending…' : 'Send a test'}</button>
        </>)}
        {msg && <p className="phone-msg">{msg}</p>}
      </section>
    </div>
  );
}
