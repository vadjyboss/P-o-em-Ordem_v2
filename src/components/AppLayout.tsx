import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  ClipboardList,
  ChefHat,
  FileText,
  Truck,
  LayoutGrid,
  WifiOff,
  RefreshCw,
  CheckCircle2,
  LogOut,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useNetworkSync, type SyncStatus } from '../hooks/useNetworkSync';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  matchPrefix: string;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/encomendas', label: 'Encomendas', icon: ClipboardList, matchPrefix: '/encomendas' },
  { to: '/producao', label: 'Produção', icon: ChefHat, matchPrefix: '/producao' },
  { to: '/guias', label: 'Guias', icon: FileText, matchPrefix: '/guias' },
  { to: '/entregas', label: 'Entregas', icon: Truck, matchPrefix: '/entregas' },
  { to: '/mais', label: 'Mais', icon: LayoutGrid, matchPrefix: '/mais' },
];

function SyncIndicator({ status }: { status: SyncStatus }) {
  if (status === 'offline') {
    return (
      <div
        className="flex items-center gap-1.5 text-xs font-semibold text-red-700 whitespace-nowrap shrink-0"
        role="status"
        aria-live="polite"
      >
        <WifiOff className="w-3.5 h-3.5 shrink-0" />
        <span>Sem ligação</span>
      </div>
    );
  }
  if (status === 'syncing') {
    return (
      <div
        className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 whitespace-nowrap shrink-0"
        role="status"
        aria-live="polite"
      >
        <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
        <span>A sincronizar</span>
      </div>
    );
  }
  return (
    <div
      className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap shrink-0"
      role="status"
      aria-live="polite"
    >
      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
      <span>Sincronizado</span>
    </div>
  );
}

export function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, signOutUser } = useAuth();
  const syncStatus = useNetworkSync();
  const location = useLocation();

  return (
    <div className="min-h-screen bg-[#FAF8F5] print:bg-white text-stone-900 flex flex-col">
      <header className="print:hidden sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-stone-200 px-4 lg:px-8 flex items-center justify-between gap-6">
        <NavLink
          to="/encomendas"
          className="text-lg font-bold tracking-tight text-stone-900 whitespace-nowrap shrink-0"
        >
          Pão em Ordem
        </NavLink>

        {/* Navegação Desktop */}
        <nav className="hidden md:flex items-center gap-6" aria-label="Navegação principal">
          {NAV_ITEMS.map((item) => {
            const isActive = location.pathname.startsWith(item.matchPrefix);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={`min-h-[44px] flex items-center text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                  isActive
                    ? 'border-amber-700 text-amber-800 font-semibold'
                    : 'border-transparent text-stone-600 hover:text-stone-900'
                }`}
              >
                {item.label}
              </NavLink>
            );
          })}
        </nav>

        {/* Estado de ligação e Sair */}
        <div className="flex items-center gap-3 shrink-0">
          <SyncIndicator status={syncStatus} />
          <span className="hidden lg:inline text-xs text-stone-500 max-w-[180px] truncate">
            {user?.email}
          </span>
          <button
            type="button"
            onClick={signOutUser}
            title="Terminar sessão"
            aria-label="Terminar sessão"
            className="min-h-[44px] min-w-[44px] px-2.5 flex items-center justify-center gap-1.5 text-xs font-semibold text-stone-700 hover:text-stone-900 hover:bg-stone-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Sair</span>
          </button>
        </div>
      </header>

      {/* Conteúdo Principal */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 pb-24 md:pb-10 print:max-w-none print:p-0">
        {children}
      </main>

      {/* Navegação Inferior Mobile */}
      <nav
        className="print:hidden md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-stone-200 pb-safe"
        aria-label="Navegação inferior"
      >
        <div className="grid grid-cols-5 h-16">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname.startsWith(item.matchPrefix);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 transition-colors ${
                  isActive
                    ? 'text-amber-800 font-semibold'
                    : 'text-stone-500 hover:text-stone-800'
                }`}
              >
                <Icon className={`w-5 h-5 shrink-0 ${isActive ? 'stroke-[2.4]' : 'stroke-[1.8]'}`} />
                <span className="text-[11px] leading-tight tracking-tight whitespace-nowrap truncate max-w-full">
                  {item.label}
                </span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
