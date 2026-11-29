import { useEffect, useState } from 'react';
import { QrCode } from 'lucide-react';
import { api, type PublicQrResponse } from '../lib/api';

interface PublicStatusPageProps {
  code: string;
}

export function PublicStatusPage({ code }: PublicStatusPageProps) {
  const [info, setInfo] = useState<PublicQrResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getPublicQr(code)
      .then((res) => setInfo(res))
      .catch(() => setInfo({ code: code.toUpperCase(), serial: null, status: 'not_found' }))
      .finally(() => setLoading(false));
  }, [code]);

  const isDisabled = info?.status === 'disabled';

  return (
    <div className="min-h-[100dvh] bg-slate-50 flex flex-col justify-center px-4 py-8 sm:py-12">
      <div className="w-full max-w-md mx-auto">
        <div className="flex items-center gap-2.5 mb-6">
          <span className="w-8 h-8 rounded-md bg-slate-900 text-white flex items-center justify-center">
            <QrCode className="w-4 h-4" />
          </span>
          <span
            className="text-base font-bold text-slate-900"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Tapify
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 sm:p-7 space-y-3">
          {loading ? (
            <div className="h-5 w-44 bg-slate-200 rounded animate-pulse" />
          ) : isDisabled ? (
            <>
              <p className="text-xs font-mono text-slate-500">Code {info?.code}</p>
              <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
                This QR code is currently inactive
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                This physical card has been paused by its administrator. Please check back later or
                contact the business directly.
              </p>
            </>
          ) : (
            <>
              <p className="text-xs font-mono text-slate-500">Code {code.toUpperCase()}</p>
              <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
                QR code not found
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                We could not find an active link for this code. Verify the address on your printed
                card and try again.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
