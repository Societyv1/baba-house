import { useEffect, useMemo, useState } from 'react';
import { api, clearAuthSession, getAuthSession } from './api';
import { Navbar } from './components/Navbar';
import { PublicMarketplace } from './components/PublicMarketplace';
import { RegisterPropertyPage } from './components/RegisterPropertyPage';
import { PropertyLandingPage } from './components/PropertyLandingPage';
import { ResidentPortal } from './components/ResidentPortal';
import { TechnicianPortal } from './components/TechnicianPortal';
import { AdminPortal } from './components/AdminPortal';
import { PlatformAdminPage } from './components/PlatformAdminPage';
import type { AuthSession, Property, UserRole } from './types';

type ParsedRoute =
  | { kind: 'marketplace' }
  | { kind: 'register_property' }
  | { kind: 'platform_admin' }
  | { kind: 'property_landing'; slug: string }
  | { kind: 'property_portal'; slug: string; role: 'resident' | 'technician' | 'admin' };

function parsePath(pathname: string): ParsedRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/') return { kind: 'marketplace' };
  if (clean === '/register-property') return { kind: 'register_property' };
  if (clean.toUpperCase() === '/ADMINBABA') return { kind: 'platform_admin' };

  const match = clean.match(/^\/p\/([^/]+)(?:\/(resident|tech|admin))?$/);
  if (match) {
    const slug = decodeURIComponent(match[1]);
    const sub = match[2];
    if (!sub) return { kind: 'property_landing', slug };
    const roleMap: Record<string, 'resident' | 'technician' | 'admin'> = {
      resident: 'resident',
      tech: 'technician',
      admin: 'admin',
    };
    return { kind: 'property_portal', slug, role: roleMap[sub] };
  }

  return { kind: 'marketplace' };
}

export function App() {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname);
  const [properties, setProperties] = useState<Property[]>([]);
  const [slugProperty, setSlugProperty] = useState<Property | null>(null);
  const [slugNotFound, setSlugNotFound] = useState(false);
  const [suspendedInfo, setSuspendedInfo] = useState<{ name?: string; reason?: string; error?: string } | null>(null);

  // Guest Saved & Compare state
  const [savedIds, setSavedIds] = useState<string[]>(['lst_1']);
  const [compareIds, setCompareIds] = useState<string[]>(['lst_1', 'lst_4']);
  const [showCompareModal, setShowCompareModal] = useState(false);

  // Auth sessions state keyed by `${propertyId}_${role}`
  const [authTick, setAuthTick] = useState(0);
  const [sseVersion, setSseVersion] = useState(0);

  const route = useMemo(() => parsePath(pathname), [pathname]);

  const navigate = (to: string) => {
    if (to === pathname) return;
    window.history.pushState({}, '', to);
    setPathname(to);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    api<Property[]>('/api/properties').then(setProperties).catch(() => {});
  }, []);

  // Resolve property by slug when inside /p/:slug/*
  const activeSlug = route.kind === 'property_landing' || route.kind === 'property_portal' ? route.slug : null;

  useEffect(() => {
    if (!activeSlug) {
      setSlugProperty(null);
      setSlugNotFound(false);
      setSuspendedInfo(null);
      return;
    }
    setSlugNotFound(false);
    setSuspendedInfo(null);
    fetch(`/api/properties/slug/${encodeURIComponent(activeSlug)}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (res.status === 403 && data.suspended) {
          setSlugProperty(null);
          setSuspendedInfo({ name: data.name, reason: data.reason, error: data.error });
          return;
        }
        if (!res.ok) {
          setSlugProperty(null);
          setSlugNotFound(true);
          return;
        }
        setSlugProperty(data as Property);
        setSlugNotFound(false);
      })
      .catch(() => {
        setSlugProperty(null);
        setSlugNotFound(true);
      });
  }, [activeSlug]);

  // Real-time SSE per property when inside /p/:slug/*
  useEffect(() => {
    if (!slugProperty) return;
    const evtSource = new EventSource(`/api/events?property_id=${slugProperty.id}`);
    const bump = () => setSseVersion((v) => v + 1);

    evtSource.addEventListener('technician_shift_updated', bump);
    evtSource.addEventListener('repair_updated', bump);
    evtSource.addEventListener('parcel_updated', bump);
    evtSource.addEventListener('bill_updated', bump);
    evtSource.addEventListener('whitelist_updated', bump);
    evtSource.addEventListener('property_theme_updated', (ev) => {
      try {
        const parsed = JSON.parse((ev as MessageEvent).data);
        if (parsed.payload && parsed.payload.id === slugProperty.id) {
          setSlugProperty(parsed.payload);
          setProperties((prev) => prev.map((p) => (p.id === parsed.payload.id ? parsed.payload : p)));
        }
      } catch {
        // ignore
      }
      bump();
    });
    evtSource.addEventListener('notification_created', bump);
    evtSource.addEventListener('property_status_updated', (ev) => {
      try {
        const parsed = JSON.parse((ev as MessageEvent).data);
        if (parsed.payload?.subscription_status === 'suspended') {
          setSuspendedInfo({
            name: slugProperty.name,
            reason: parsed.payload.suspended_reason,
            error: 'เว็บไซต์โครงการนี้ถูกระงับการใช้งานชั่วคราว กรุณาติดต่อผู้ดูแลระบบ BABA HOUSE',
          });
          setSlugProperty(null);
        }
      } catch {
        // ignore
      }
    });

    return () => evtSource.close();
  }, [slugProperty?.id]);

  // White-Label CSS Variables & document.title
  const isWhiteLabel = route.kind === 'property_landing' || route.kind === 'property_portal';
  const portalRole: UserRole | null = route.kind === 'property_portal' ? route.role : null;

  useEffect(() => {
    const root = document.documentElement;
    if (isWhiteLabel && slugProperty) {
      const theme = slugProperty.theme_config;
      root.style.setProperty('--brand-primary', theme.primaryColor || '#0f766e');
      root.style.setProperty('--brand-secondary', theme.secondaryColor || '#d97706');
      const suffix =
        portalRole === 'resident'
          ? 'Resident Portal'
          : portalRole === 'technician'
            ? 'Technician App'
            : portalRole === 'admin'
              ? 'Admin Portal'
              : 'หน้าหลักโครงการ';
      document.title = `${slugProperty.name} — ${suffix}`;
    } else {
      root.style.setProperty('--brand-primary', '#0f766e');
      root.style.setProperty('--brand-secondary', '#d97706');
      document.title =
        route.kind === 'register_property'
          ? 'ลงทะเบียนเปิดโครงการใหม่ — BABA HOUSE'
          : 'BABA HOUSE — แพลตฟอร์มค้นหาที่พัก & บริหารโครงการ';
    }
  }, [isWhiteLabel, slugProperty, portalRole, route.kind]);

  const currentSession: AuthSession | null = useMemo(() => {
    if (!slugProperty || !portalRole) return null;
    void authTick;
    return getAuthSession(slugProperty.id, portalRole);
  }, [slugProperty?.id, portalRole, authTick]);

  const handleAuthenticated = (_session: AuthSession) => {
    setAuthTick((t) => t + 1);
  };

  const handleLogout = () => {
    if (!slugProperty || !portalRole) return;
    clearAuthSession(slugProperty.id, portalRole);
    setAuthTick((t) => t + 1);
  };

  const toggleSave = (id: string) => {
    setSavedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  if (route.kind === 'platform_admin') {
    return <PlatformAdminPage />;
  }

  const isDarkTheme = isWhiteLabel && slugProperty?.theme_config?.mode === 'dark';

  return (
    <div className={`min-h-screen transition-colors ${isDarkTheme ? 'theme-dark bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900'}`}>
      <Navbar
        isWhiteLabel={isWhiteLabel}
        activeProperty={slugProperty}
        portalRole={portalRole}
        savedCount={savedIds.length}
        compareCount={compareIds.length}
        onOpenSavedCompare={() => setShowCompareModal(true)}
        onNavigate={navigate}
        isAuthenticated={Boolean(currentSession)}
        onLogout={handleLogout}
      />

      <main className="pb-14">
        {route.kind === 'marketplace' && (
          <PublicMarketplace
            properties={properties}
            activeProperty={null}
            savedIds={savedIds}
            compareIds={compareIds}
            onToggleSave={toggleSave}
            onToggleCompare={toggleCompare}
            showCompareModal={showCompareModal}
            onCloseCompareModal={() => setShowCompareModal(false)}
          />
        )}

        {route.kind === 'register_property' && (
          <RegisterPropertyPage
            onRegistered={(prop) => {
              setProperties((prev) => [...prev, prop]);
              setSlugProperty(prop);
              setAuthTick((t) => t + 1);
            }}
            onNavigate={navigate}
          />
        )}

        {isWhiteLabel && suspendedInfo && (
          <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center mx-auto text-3xl font-extrabold">
              !
            </div>
            <h1 className="text-2xl font-extrabold text-rose-700">
              {suspendedInfo.name ? `${suspendedInfo.name} — ` : ''}ถูกระงับการใช้งานชั่วคราว
            </h1>
            <p className="text-sm text-slate-600">{suspendedInfo.error}</p>
            {suspendedInfo.reason && (
              <p className="text-xs px-4 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 inline-block">
                สาเหตุ: {suspendedInfo.reason}
              </p>
            )}
            <div>
              <button
                onClick={() => navigate('/')}
                className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-bold cursor-pointer"
              >
                กลับหน้าแรก Marketplace
              </button>
            </div>
          </div>
        )}

        {isWhiteLabel && slugNotFound && (
          <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-3">
            <h1 className="text-2xl font-extrabold">ไม่พบโครงการนี้ในระบบ</h1>
            <p className="text-sm text-slate-500">ตรวจสอบ URL slug อีกครั้ง หรือกลับไปหน้า Marketplace กลาง</p>
            <button
              onClick={() => navigate('/')}
              className="px-5 py-2.5 rounded-xl bg-teal-700 text-white text-sm font-bold cursor-pointer"
            >
              กลับหน้าแรก Marketplace
            </button>
          </div>
        )}

        {route.kind === 'property_landing' && slugProperty && (
          <PropertyLandingPage property={slugProperty} onNavigate={navigate} />
        )}

        {route.kind === 'property_portal' && slugProperty && route.role === 'resident' && (
          <ResidentPortal
            activeProperty={slugProperty}
            session={currentSession}
            onAuthenticated={handleAuthenticated}
            sseVersion={sseVersion}
          />
        )}

        {route.kind === 'property_portal' && slugProperty && route.role === 'technician' && (
          <TechnicianPortal
            activeProperty={slugProperty}
            session={currentSession}
            onAuthenticated={handleAuthenticated}
            sseVersion={sseVersion}
          />
        )}

        {route.kind === 'property_portal' && slugProperty && route.role === 'admin' && (
          <AdminPortal
            activeProperty={slugProperty}
            session={currentSession}
            onAuthenticated={handleAuthenticated}
            onPropertyUpdated={(updated) => {
              setSlugProperty(updated);
              setProperties((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
            }}
            sseVersion={sseVersion}
          />
        )}
      </main>
    </div>
  );
}

export default App;
