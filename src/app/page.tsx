'use client';

import { useEffect, useState } from 'react';
import { collectFingerprint, type FingerprintData } from '@/lib/fingerprint';
import { collectAdvancedData, type AdvancedData } from '@/lib/advanced';
import type { GeoLocation } from './api/visitor/route';
import AISideMenu from '@/components/AISideMenu';

interface ServerData {
  ip: string;
  geo: GeoLocation | null;
}

interface InfoRowProps {
  label: string;
  value: string | number | boolean | null | undefined;
  highlight?: boolean;
  warning?: boolean;
}

function InfoRow({ label, value, highlight, warning }: InfoRowProps) {
  const displayValue =
    value === null || value === undefined
      ? 'N/A'
      : typeof value === 'boolean'
        ? value ? 'Yes' : 'No'
        : String(value);

  return (
    <div className="info-row">
      <span className="info-label">{label}</span>
      <span className={`info-value ${highlight ? 'highlight' : ''} ${warning ? 'warning' : ''}`}>
        {displayValue}
      </span>
    </div>
  );
}

function ListRow({ label, items, warning }: { label: string; items: string[]; warning?: boolean }) {
  if (items.length === 0) {
    return (
      <div className="info-row">
        <span className="info-label">{label}</span>
        <span className="info-value text-zinc-500">None detected</span>
      </div>
    );
  }

  return (
    <div className="info-row flex-col items-start gap-2">
      <span className="info-label">{label}</span>
      <div className="flex flex-wrap gap-1">
        {items.map((item) => (
          <span
            key={item}
            className={`text-xs px-2 py-1 rounded-full ${warning
              ? 'bg-amber-500/20 text-amber-400'
              : 'bg-blue-500/20 text-blue-400'
              }`}
          >
            {item}
          </span>
        ))}
      </div>
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-3">
      {[1, 2, 3].map((i) => (
        <div key={i} className="flex justify-between">
          <div className="skeleton h-4 w-24" />
          <div className="skeleton h-4 w-32" />
        </div>
      ))}
    </div>
  );
}

interface InfoCardProps {
  title: string;
  icon: string;
  children: React.ReactNode;
  loading?: boolean;
}

function InfoCard({ title, icon, children, loading }: InfoCardProps) {
  return (
    <div className="info-card">
      <div className="info-card-header">
        <span className="text-xl">{icon}</span>
        <h2>{title}</h2>
      </div>
      <div className="info-card-content">
        {loading ? <LoadingSkeleton /> : children}
      </div>
    </div>
  );
}

export default function Home() {
  const [fingerprint, setFingerprint] = useState<FingerprintData | null>(null);
  const [serverData, setServerData] = useState<ServerData | null>(null);
  const [advancedData, setAdvancedData] = useState<AdvancedData | null>(null);
  const [loading, setLoading] = useState(true);
  const [aiMenuOpen, setAiMenuOpen] = useState(false);

  // Combined data for AI analysis
  const [combinedData, setCombinedData] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    async function gatherData() {
      try {
        // Collect client-side fingerprint
        const fp = await collectFingerprint();
        setFingerprint(fp);

        // Fetch server-side data (IP + geo)
        const res = await fetch('/api/visitor');
        const data = await res.json();
        setServerData(data.server);

        // Collect advanced data (extensions, wallets, apps, VPN, social)
        const advanced = await collectAdvancedData(data.server?.geo?.timezone);
        setAdvancedData(advanced);

        // Combine all data for AI analysis
        setCombinedData({
          fingerprint: fp,
          server: data.server,
          advanced: advanced,
        });
      } catch (error) {
        console.error('Failed to gather data:', error);
      } finally {
        setLoading(false);
      }
    }

    gatherData();
  }, []);

  // Count detected social logins
  const socialLoginCount = advancedData
    ? Object.values(advancedData.socialLogins).filter(Boolean).length
    : 0;

  const detectedSocialLogins = advancedData
    ? Object.entries(advancedData.socialLogins)
      .filter(([, v]) => v)
      .map(([k]) => k.charAt(0).toUpperCase() + k.slice(1))
    : [];

  return (
    <>
      {/* AI Side Menu */}
      <AISideMenu
        fingerprint={combinedData}
        isOpen={aiMenuOpen}
        onToggle={() => setAiMenuOpen(!aiMenuOpen)}
      />

      <main className={`min-h-screen p-6 md:p-12 transition-all duration-300 ${aiMenuOpen ? 'ml-[320px]' : ''}`}>
        {/* Header */}
        <header className="mb-10 text-center">
          <div className="inline-flex items-center gap-3 mb-4">
            <div className="pulse" />
            <span className="text-sm text-zinc-400">Live Analysis</span>
          </div>
          <h1 className="text-3xl md:text-4xl font-bold mb-2">
            Your Browser Fingerprint
          </h1>
          <p className="text-zinc-400 max-w-xl mx-auto">
            This is what websites can learn about you in milliseconds, without asking for permission.
          </p>
        </header>

        {/* Dashboard Grid */}
        <div className="max-w-5xl mx-auto grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {/* Identity Card */}
          <InfoCard title="Identity" icon="🔑" loading={loading}>
            <InfoRow label="Fingerprint ID" value={fingerprint?.fingerprintId} highlight />
            <InfoRow label="IP Address" value={serverData?.ip} warning />
            <InfoRow label="Platform" value={fingerprint?.platform} />
            <InfoRow label="Language" value={fingerprint?.language} />
            <InfoRow label="Cookies" value={fingerprint?.cookiesEnabled} />
            <InfoRow label="Do Not Track" value={fingerprint?.doNotTrack} />
          </InfoCard>

          {/* Location Card */}
          <InfoCard title="Location" icon="📍" loading={loading}>
            <InfoRow label="City" value={serverData?.geo?.city} />
            <InfoRow label="Region" value={serverData?.geo?.region} />
            <InfoRow label="Country" value={serverData?.geo?.country} />
            <InfoRow
              label="Coordinates"
              value={
                serverData?.geo
                  ? `${serverData.geo.lat.toFixed(2)}, ${serverData.geo.lon.toFixed(2)}`
                  : null
              }
              warning
            />
            <InfoRow label="Timezone" value={fingerprint?.timezone} />
            <InfoRow label="ISP" value={serverData?.geo?.isp} />
          </InfoCard>

          {/* Hardware Card */}
          <InfoCard title="Hardware" icon="💻" loading={loading}>
            <InfoRow label="CPU Cores" value={fingerprint?.hardwareConcurrency} />
            <InfoRow
              label="RAM"
              value={fingerprint?.deviceMemory ? `${fingerprint.deviceMemory} GB` : null}
            />
            <InfoRow label="GPU Vendor" value={fingerprint?.webglVendor} />
            <InfoRow
              label="GPU"
              value={
                fingerprint?.webglRenderer
                  ? fingerprint.webglRenderer.length > 30
                    ? fingerprint.webglRenderer.substring(0, 30) + '...'
                    : fingerprint.webglRenderer
                  : null
              }
            />
            <InfoRow label="Touch Points" value={fingerprint?.maxTouchPoints} />
          </InfoCard>

          {/* Display Card */}
          <InfoCard title="Display" icon="🖥️" loading={loading}>
            <InfoRow
              label="Screen"
              value={fingerprint ? `${fingerprint.screenWidth} × ${fingerprint.screenHeight}` : null}
            />
            <InfoRow
              label="Window"
              value={fingerprint ? `${fingerprint.windowWidth} × ${fingerprint.windowHeight}` : null}
            />
            <InfoRow
              label="Color Depth"
              value={fingerprint?.screenColorDepth ? `${fingerprint.screenColorDepth}-bit` : null}
            />
            <InfoRow
              label="Pixel Ratio"
              value={fingerprint?.devicePixelRatio ? `${fingerprint.devicePixelRatio}x` : null}
            />
          </InfoCard>

          {/* VPN Detection Card */}
          <InfoCard title="VPN Detection" icon="🛡️" loading={loading}>
            <InfoRow
              label="Using VPN"
              value={advancedData?.vpn.likelyUsingVPN ? 'Likely Yes' : 'Probably Not'}
              warning={advancedData?.vpn.likelyUsingVPN}
            />
            <InfoRow
              label="Timezone Mismatch"
              value={advancedData?.vpn.timezoneIPMismatch}
              warning={advancedData?.vpn.timezoneIPMismatch}
            />
            {advancedData?.vpn.reasons.map((reason, i) => (
              <InfoRow key={i} label={`Reason ${i + 1}`} value={reason} warning />
            ))}
          </InfoCard>

          {/* Social Logins Card */}
          <InfoCard title="Social Logins" icon="👤" loading={loading}>
            <InfoRow
              label="Detected Services"
              value={socialLoginCount > 0 ? `${socialLoginCount} found` : 'None detected'}
              warning={socialLoginCount > 0}
            />
            <ListRow label="Logged Into" items={detectedSocialLogins} warning />
          </InfoCard>

          {/* Browser Extensions Card */}
          <InfoCard title="Extensions" icon="🧩" loading={loading}>
            <ListRow
              label="Detected"
              items={advancedData?.extensions || []}
              warning
            />
          </InfoCard>

          {/* Crypto Wallets Card */}
          <InfoCard title="Crypto Wallets" icon="💰" loading={loading}>
            <ListRow
              label="Detected"
              items={advancedData?.cryptoWallets || []}
              warning
            />
          </InfoCard>

          {/* Installed Apps Card */}
          <InfoCard title="Installed Apps" icon="📱" loading={loading}>
            <ListRow
              label="Detected"
              items={advancedData?.installedApps || []}
            />
          </InfoCard>
        </div>

        {/* Footer */}
        <footer className="mt-12 text-center text-sm text-zinc-500">
          <p>
            This demo collects no data — everything is calculated in your browser and discarded after.
          </p>
        </footer>
      </main>
    </>
  );
}
