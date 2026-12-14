'use client';
import { useEffect, useRef, useState } from 'react';
import { Alert, Button } from '@mui/material';
import { useRouter } from 'next/navigation';
import type { Api } from './equipment';
import {
  assetUrl,
  endpoint,
  labelFields,
  sizes,
  saveUrl,
  type Settings,
  type ProfileAsset,
} from './profile-shared';

export function LabelStudio({
  items,
  settings,
  company,
  site,
  onPrinted,
  autoPreview = false,
}: {
  autoPreview?: boolean;
  items: ProfileAsset[];
  settings: Settings;
  company: string;
  site: string;
  onPrinted?: () => void;
}) {
  const [size, setSize] = useState(settings.size),
    [fields, setFields] = useState(settings.fields),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [preview, setPreview] = useState('');
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  async function documentUrl(record: boolean) {
    const r = await fetch('/api/v1/profile/assets/labels/print', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Laya-Company': encodeURIComponent(company),
        'X-Laya-Site': encodeURIComponent(site),
      },
      body: JSON.stringify({ ids: items.map((a) => a._id), size, fields, record }),
    });
    if (!r.ok) throw Error((await r.json()).message);
    return URL.createObjectURL(await r.blob());
  }
  const firstId = items[0]?._id;
  useEffect(() => {
    if (!autoPreview || !firstId) return;
    let active = true;
    let objectUrl = '';
    fetch('/api/v1/profile/assets/labels/print', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Laya-Company': encodeURIComponent(company),
        'X-Laya-Site': encodeURIComponent(site),
      },
      body: JSON.stringify({ ids: [firstId], size: settings.size, fields: settings.fields, record: false }),
    })
      .then(async (r) => {
        if (!r.ok) throw Error((await r.json()).message);
        return r.blob();
      })
      .then((blob) => {
        if (active) {
          objectUrl = URL.createObjectURL(blob);
          setPreview(objectUrl);
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [autoPreview, firstId, settings.size, settings.fields, company, site]);
  async function action(kind: string) {
    setBusy(true);
    setError('');
    try {
      if (kind === 'png') {
        const item = items[0];
        const qr = new Image();
        qr.src = '/api/v1/' + endpoint(item._id) + '/qr.png';
        await qr.decode();
        const [w, h] = size === 'A4' ? [70, 37] : size.split('×').map(Number);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(w * 12);
        canvas.height = Math.round(h * 12);
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        const side = Math.min(canvas.height, canvas.width * 0.49);
        ctx.drawImage(qr, 0, 0, side, side);
        ctx.fillStyle = '#111';
        ctx.font = Math.max(12, Math.round(w / 2)) + 'px sans-serif';
        const lines: Record<string, string | undefined> = {
          logo: 'LayaAsset',
          assetId: item.assetId || item.tag,
          name: item.name,
          serial: item.serial,
          category: item.category,
          site: item.site,
          phone: settings.phone,
        };
        fields
          .filter((f) => lines[f])
          .forEach((f, i) =>
            ctx.fillText(lines[f]!, side + 4, 25 + i * (canvas.height / 8), canvas.width - side - 10),
          );
        saveUrl(canvas.toDataURL('image/png'), item.tag + '-label.png');
        return;
      }
      const url = await documentUrl(kind === 'print');
      if (kind === 'pdf') {
        saveUrl(url, 'asset-labels.pdf');
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      } else {
        setPreview(url);
        if(frame.current)frame.current.onload=null;
        if (kind === 'print') {
          if (frame.current)
            frame.current.onload = () => {
              if(frame.current){frame.current.onload=null;frame.current.contentWindow?.print();}
            };
          onPrinted?.();
        }
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel audit-panel">
      <h2>QR labels</h2>
      {error && <Alert severity="error">{error}</Alert>}
      <div className="asset-actions">
        <label>
          Label size{' '}
          <select value={size} onChange={(e) => setSize(e.target.value)}>
            {sizes.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        {labelFields.map((f) => (
          <label key={f}>
            <input
              type="checkbox"
              checked={fields.includes(f)}
              onChange={(e) => setFields((p) => (e.target.checked ? [...p, f] : p.filter((k) => k !== f)))}
            />
            {f}
          </label>
        ))}
      </div>
      <div className="asset-actions">
        {['preview', 'print', 'pdf', ...(items.length === 1 ? ['png'] : [])].map((k, i) => (
          <Button key={k} disabled={busy || !items.length} onClick={() => void action(k)}>
            {['Preview labels', 'Print labels', 'Download PDF', 'Download PNG'][i]}
          </Button>
        ))}
      </div>
      <iframe
        title="Label print preview"
        ref={frame}
        src={preview || undefined}
        hidden={!preview}
        style={{ width: '100%', height: 420 }}
      />
    </section>
  );
}
export function Scanner({ api }: { api: Api }) {
  const video = useRef<HTMLVideoElement>(null),
    stream = useRef<MediaStream | null>(null),
    raf = useRef(0),
    active = useRef(false);
  const [error, setError] = useState(''),
    [url, setUrl] = useState(''),
    [camera, setCamera] = useState(false),
    [loc, setLoc] = useState(false);
  const router = useRouter();
  function stop() {
    active.current = false;
    cancelAnimationFrame(raf.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setCamera(false);
  }
  useEffect(
    () => () => {
      active.current = false;
      cancelAnimationFrame(raf.current);
      stream.current?.getTracks().forEach((t) => t.stop());
    },
    [],
  );
  async function scan(value: string) {
    setError('');
    try {
      let position: { latitude?: number; longitude?: number } = {};
      if (loc && navigator.geolocation) {
        position = await new Promise((resolve) =>
          navigator.geolocation.getCurrentPosition(
            (p) => resolve({ latitude: p.coords.latitude, longitude: p.coords.longitude }),
            () => resolve({}),
            { timeout: 4000 },
          ),
        );
      }
      const r = await api<{ id: string }>('profile/assets/scan', { url: value, ...position });
      router.push(assetUrl(r.id));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function start() {
    stop();
    active.current = true;
    setError('');
    try {
      const jsQR = (await import('jsqr')).default;
      const source = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      if (!active.current) {
        source.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = source;
      setCamera(true);
      video.current!.srcObject = source;
      await video.current!.play();
      const c = document.createElement('canvas');
      const ctx = c.getContext('2d', { willReadFrequently: true })!;
      function tick() {
        const v = video.current;
        if (!v || !active.current) return;
        if (v.readyState >= 2) {
          c.width = 480;
          c.height = Math.round((480 * v.videoHeight) / v.videoWidth);
          ctx.drawImage(v, 0, 0, c.width, c.height);
          const result = jsQR(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
          if (result) {
            stop();
            void scan(result.data);
            return;
          }
        }
        raf.current = requestAnimationFrame(tick);
      }
      tick();
    } catch (e) {
      stop();
      setError((e as Error).message);
    }
  }
  return (
    <main className="main">
      <h1>QR Code &amp; Barcode Management</h1>
      <section className="panel audit-panel">
        <h2>Scan an asset label</h2>
        {error && <Alert severity="error">{error}</Alert>}
        <video ref={video} hidden={!camera} muted playsInline style={{ maxWidth: '100%' }} />
        <div className="asset-actions">
          <Button onClick={camera ? stop : () => void start()}>
            {camera ? 'Stop camera' : 'Start camera'}
          </Button>
          <label>
            <input type="checkbox" checked={loc} onChange={(e) => setLoc(e.target.checked)} />
            Include scan location
          </label>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void scan(url);
          }}
        >
          <label>
            QR URL <input type="url" required value={url} onChange={(e) => setUrl(e.target.value)} />
          </label>
          <Button type="submit">Open scanned asset</Button>
        </form>
      </section>
    </main>
  );
}
