import QRCode from 'qrcode';

const QR_OPTIONS = {
  type: 'svg' as const,
  margin: 0,
  width: 132,
  errorCorrectionLevel: 'M' as const,
  color: {
    dark: '#0e2145',
    light: '#f7f1e6',
  },
};

/** Genera el QR de un banner como SVG inline, sin escribir archivos. */
export async function bannerQrSvg(url: string): Promise<string> {
  return QRCode.toString(url, QR_OPTIONS);
}
