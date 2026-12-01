import React from 'react';
import { Building2, Heart, Scale, PlusCircle, LogOut, ArrowLeft } from 'lucide-react';
import type { Property, UserRole } from '../types';

interface NavbarProps {
  isWhiteLabel: boolean;
  activeProperty: Property | null;
  portalRole?: UserRole | null;
  savedCount: number;
  compareCount: number;
  onOpenSavedCompare: () => void;
  onNavigate: (path: string) => void;
  isAuthenticated?: boolean;
  onLogout?: () => void;
}

const PORTAL_BADGES: Partial<Record<UserRole, string>> = {
  resident: 'Resident Portal',
  technician: 'Technician App',
  admin: 'Admin & No-Code',
};

export const Navbar: React.FC<NavbarProps> = ({
  isWhiteLabel,
  activeProperty,
  portalRole,
  savedCount,
  compareCount,
  onOpenSavedCompare,
  onNavigate,
  isAuthenticated,
  onLogout,
}) => {
  const logoUrl = isWhiteLabel ? activeProperty?.theme_config?.logoUrl : undefined;
  const isDark = isWhiteLabel && activeProperty?.theme_config?.mode === 'dark';
  const brandTitle = isWhiteLabel && activeProperty ? activeProperty.name : 'BABA HOUSE';
  const brandSubtitle = isWhiteLabel && activeProperty
    ? activeProperty.tagline || activeProperty.location
    : 'แพลตฟอร์มค้นหาที่พัก & บริหารโครงการอัจฉริยะ';

  return (
    <header
      className={`sticky top-0 z-40 border-b backdrop-blur-md transition-colors ${
        isDark ? 'bg-slate-900/95 border-slate-800 text-slate-100' : 'bg-white/95 border-slate-200 text-slate-900'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        {/* Brand: White-Label Property on /p/:slug/* OR BABA HOUSE on / */}
        <div
          onClick={() => onNavigate(isWhiteLabel && activeProperty ? `/p/${activeProperty.slug}` : '/')}
          className="flex items-center gap-3 cursor-pointer"
        >
          <div className="w-10 h-10 rounded-xl overflow-hidden shadow-sm border border-slate-200/60 flex items-center justify-center brand-bg text-white shrink-0">
            {logoUrl ? (
              <img src={logoUrl} alt={brandTitle} className="w-full h-full object-cover" />
            ) : (
              <Building2 className="w-5 h-5" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-extrabold tracking-tight text-base sm:text-lg">{brandTitle}</span>
              {portalRole && PORTAL_BADGES[portalRole] && (
                <span
                  className="text-[11px] font-bold px-2.5 py-0.5 rounded-full text-white"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  {PORTAL_BADGES[portalRole]}
                </span>
              )}
            </div>
            <p className={`text-xs line-clamp-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              {brandSubtitle}
            </p>
          </div>
        </div>

        {/* Right Actions (Zero Dev Role Switcher!) */}
        <div className="flex items-center gap-2 flex-wrap">
          {!isWhiteLabel ? (
            <>
              <button
                onClick={onOpenSavedCompare}
                className="flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-xs transition cursor-pointer"
              >
                <Heart className={`w-3.5 h-3.5 ${savedCount > 0 ? 'fill-rose-500 text-rose-500' : 'text-slate-400'}`} />
                <span>โปรด ({savedCount})</span>
                <span className="text-slate-300">|</span>
                <Scale className="w-3.5 h-3.5 text-teal-600" />
                <span>เทียบ ({compareCount}/3)</span>
              </button>
              <button
                onClick={() => onNavigate('/register-property')}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-white text-xs font-bold shadow-sm hover:opacity-95 transition cursor-pointer"
                style={{ backgroundColor: 'var(--brand-primary)' }}
              >
                <PlusCircle className="w-4 h-4" />
                <span>เปิดโครงการใหม่ (B2B)</span>
              </button>
            </>
          ) : (
            <>
              {portalRole && activeProperty && (
                <button
                  onClick={() => onNavigate(`/p/${activeProperty.slug}`)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                    isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> หน้าโครงการ
                </button>
              )}
              {isAuthenticated && onLogout && (
                <button
                  onClick={onLogout}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" /> ออกจากระบบ
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </header>
  );
};
