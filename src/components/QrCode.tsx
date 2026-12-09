import { useEffect, useState } from 'preact/hooks';
import QRCode from 'qrcode';

/** QR code as inline SVG (crisp at any TV size). */
export function QrCode({ text, class: cls }: { text: string; class?: string }) {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    let live = true;
    QRCode.toString(text, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#1B1530', light: '#FFF4E0' } })
      .then((s) => live && setSvg(s))
      .catch(() => live && setSvg(''));
    return () => void (live = false);
  }, [text]);
  return <div class={cls} role="img" aria-label="QR code to join" dangerouslySetInnerHTML={{ __html: svg }} />;
}
