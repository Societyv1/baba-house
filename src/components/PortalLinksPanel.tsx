import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, Check, ExternalLink, QrCode, Link2, X } from 'lucide-react';
import type { Property } from '../types';

interface PortalLinksPanelProps {
  property: Property;
}

export const PortalLinksPanel: React.FC<PortalLinksPanelProps> = ({ property }) => {
  const origin = window.location.origin;
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [qrTarget, setQrTarget] = useState<{ label: string; url: string; dataUrl: string } | null>(null);

  const links = [
    {
      key: 'landing',
      label: 'หน้าโครงการ (White-Label)',
      desc: 'สำหรับผู้สนใจดูห้องว่างและทางเข้าหลักของโครงการ',
      url: `${origin}/p/${property.slug}`,
    },
    {
      key: 'resident',
      label: 'ทางเข้าลูกบ้าน (Resident)',
      desc: 'ส่งให้ลูกบ้านหรือพิมพ์ QR ติดหน้าลิฟต์/ล็อบบี้',
      url: `${origin}/p/${property.slug}/resident`,
    },
    {
      key: 'tech',
      label: 'ทางเข้าช่างซ่อม (Technician)',
      desc: 'ส่งให้ช่างประจำตึกเปิดบนมือถือเพื่อเข้าเวร-ปิดงาน',
      url: `${origin}/p/${property.slug}/tech`,
    },
    {
      key: 'admin',
      label: 'ทางเข้าแอดมิน (Admin)',
      desc: 'สำหรับเจ้าของโครงการและนิติบุคคล',
      url: `${origin}/p/${property.slug}/admin`,
    },
  ];

  const handleCopy = async (key: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleShowQr = async (label: string, url: string) => {
    const dataUrl = await QRCode.toDataURL(url, { width: 260, margin: 2 });
    setQrTarget({ label, url, dataUrl });
  };

  useEffect(() => {
    setQrTarget(null);
  }, [property.id, property.slug]);

  return (
    <div className="space-y-3 text-left">
      {property.custom_domain && (
        <div className="p-2.5 rounded-xl bg-teal-50 border border-teal-200 text-teal-900 text-xs font-semibold flex items-center gap-2">
          <Link2 className="w-4 h-4 shrink-0" />
          <span>Custom Domain ที่ผูกไว้: <code className="font-mono">{property.custom_domain}</code></span>
        </div>
      )}

      {links.map((item) => (
        <div key={item.key} className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-slate-900 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-bold text-xs sm:text-sm">{item.label}</p>
              <p className="text-[11px] text-slate-500">{item.desc}</p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleCopy(item.key, item.url)}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                {copiedKey === item.key ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-emerald-700">คัดลอกแล้ว</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>คัดลอก</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => handleShowQr(item.label, item.url)}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5" /> QR
              </button>
              <a
                href={item.url}
                target="_blank"
                rel="noreferrer"
                className="px-2.5 py-1.5 rounded-lg text-white text-xs font-bold flex items-center gap-1"
                style={{ backgroundColor: property.theme_config?.primaryColor || '#0f766e' }}
              >
                <ExternalLink className="w-3.5 h-3.5" /> เปิดดู
              </a>
            </div>
          </div>
          <code className="block text-[11px] font-mono text-teal-800 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 break-all">
            {item.url}
          </code>
        </div>
      ))}

      {qrTarget && (
        <div className="p-4 rounded-2xl border border-slate-200 bg-white text-slate-900 text-center space-y-2 relative">
          <button
            type="button"
            onClick={() => setQrTarget(null)}
            className="absolute top-2.5 right-2.5 p-1 rounded-full hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
          <p className="text-xs font-extrabold">{qrTarget.label} — {property.name}</p>
          <img src={qrTarget.dataUrl} alt="Portal QR" className="w-44 h-44 mx-auto rounded-xl border p-1" />
          <p className="text-[11px] font-mono text-slate-500 break-all">{qrTarget.url}</p>
          <a
            href={qrTarget.dataUrl}
            download={`${property.slug}-qr.png`}
            className="inline-block px-4 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold"
          >
            ดาวน์โหลด QR Code (.png)
          </a>
        </div>
      )}
    </div>
  );
};
