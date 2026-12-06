import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Globe, Menu, ShieldCheck, X } from 'lucide-react';
import { useApp } from '../context/useApp';
import { COMING_SOON_LANGUAGES, SUPPORTED_LANGUAGES, useTranslations } from '../i18n/translations';
import { votingService } from '../services';

export function Navbar() {
  const { language, setLanguage, voterSession } = useApp();
  const t = useTranslations(language);
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);

  const links = [
    { to: '/', label: t.nav.home },
    { to: voterSession ? '/ballot' : '/login', label: t.nav.vote },
    { to: '/results', label: t.nav.results },
    { to: '/audit', label: t.nav.audit },
    { to: '/architecture', label: t.nav.architecture },
    { to: '/insights', label: t.nav.insights },
    { to: '/assisted', label: t.nav.assisted },
    { to: '/admin/login', label: t.nav.admin },
  ];

  const isActive = (to: string) =>
    to === '/' ? location.pathname === '/' : location.pathname.startsWith(to.split('/').slice(0, 2).join('/'));

  return (
    <header className="sticky top-0 z-40 shadow-sm">
      {/* Permanent slim academic prototype banner */}
      <div
        role="region"
        aria-label="Academic prototype notice"
        className="bg-[#FF9933] text-[#0B1F3A] text-xs font-semibold text-center px-3 py-1.5"
      >
        <span>⚠️ {t.tagline}</span>
        <span className="ml-2 hidden sm:inline-block px-2 py-0.5 rounded bg-[#0B1F3A]/10 text-[10px] uppercase tracking-wider">
          {votingService.mode === 'supabase' ? 'Supabase Backend' : 'Local Demo Mode'}
        </span>
      </div>

      {/* Main Civic-Tech Navigation */}
      <div className="bg-[#0B1F3A] text-white border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 py-2.5 flex items-center justify-between gap-3">
          <Link
            to="/"
            className="flex items-center gap-2.5 font-extrabold text-lg tracking-tight min-h-[44px] pr-2"
            aria-label="E-Matdaan Home"
          >
            <span className="w-9 h-9 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center text-[#FF9933]">
              <ShieldCheck size={20} />
            </span>
            <span>
              {t.brand}
              <span className="block text-[10px] font-medium text-slate-300 tracking-wider uppercase">
                Student Council 2026
              </span>
            </span>
          </Link>

          {/* Desktop nav */}
          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1">
            {links.map((l) => (
              <Link
                key={l.to + l.label}
                to={l.to}
                className={`min-h-[44px] inline-flex items-center px-3 rounded-xl text-sm font-medium transition-colors ${
                  isActive(l.to)
                    ? 'bg-[#FF9933] text-[#0B1F3A] font-bold'
                    : 'text-slate-100 hover:bg-white/10'
                }`}
              >
                {l.label}
              </Link>
            ))}
          </nav>

          {/* Language Switcher + Mobile Hamburger */}
          <div className="flex items-center gap-2">
            <div className="relative">
              <button
                type="button"
                onClick={() => setLangOpen((o) => !o)}
                aria-expanded={langOpen}
                aria-label="Change language"
                className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Globe size={16} />
                <span>{language === 'en' ? 'EN' : 'हिन्दी'}</span>
              </button>

              {langOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-56 rounded-2xl bg-white text-slate-900 shadow-xl border border-slate-200 p-2 z-50"
                >
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-2 py-1">
                    Active Languages
                  </div>
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <button
                      key={lang.code}
                      role="menuitemradio"
                      aria-checked={language === lang.code}
                      onClick={() => {
                        setLanguage(lang.code);
                        setLangOpen(false);
                      }}
                      className={`w-full min-h-[44px] px-3 rounded-xl text-left text-sm flex items-center justify-between cursor-pointer ${
                        language === lang.code ? 'bg-[#0B1F3A] text-white font-semibold' : 'hover:bg-slate-100'
                      }`}
                    >
                      <span>{lang.native}</span>
                      {language === lang.code && <span>✓</span>}
                    </button>
                  ))}
                  <div className="border-t border-slate-100 my-1.5" />
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-2 py-1">
                    Coming Soon
                  </div>
                  {COMING_SOON_LANGUAGES.map((lang) => (
                    <div
                      key={lang.code}
                      className="px-3 py-1.5 text-xs text-slate-400 flex items-center justify-between"
                    >
                      <span>{lang.label}</span>
                      <span className="text-[10px] bg-slate-100 px-1.5 py-0.5 rounded">Soon</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMobileOpen((o) => !o)}
              aria-expanded={mobileOpen}
              aria-label="Toggle mobile navigation"
              className="lg:hidden min-h-[44px] min-w-[44px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
            >
              {mobileOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {/* Mobile menu */}
        {mobileOpen && (
          <nav aria-label="Mobile navigation" className="lg:hidden px-4 pb-4 grid grid-cols-2 gap-2">
            {links.map((l) => (
              <Link
                key={l.to + l.label}
                to={l.to}
                onClick={() => setMobileOpen(false)}
                className={`min-h-[44px] px-3 rounded-xl text-sm font-medium flex items-center ${
                  isActive(l.to)
                    ? 'bg-[#FF9933] text-[#0B1F3A] font-bold'
                    : 'bg-white/5 text-slate-100 hover:bg-white/15'
                }`}
              >
                {l.label}
              </Link>
            ))}
          </nav>
        )}
      </div>
    </header>
  );
}
