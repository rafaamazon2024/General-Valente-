import React, { useEffect, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { ArrowUpRight, BarChart3, CalendarDays, CalendarRange, Home, LayoutGrid, Menu, Repeat, Target, BookOpen, Sparkles, User as UserIcon } from 'lucide-react';
import { StudyBridgeProvider } from './integration/StudyBridgeProvider';
import { WorkspaceProvider } from './valente/workspace';
import { AssistantPage, LibraryPage } from './valente/pages/Workspace';
import Rotina from './pages/Rotina';
import LockScreen from './components/LockScreen';
import Login from './pages/Login';
import { useAuth } from './components/AuthContext';
import { db, doc, onSnapshot } from './firebase';
import { PlayerProvider } from './valente/player';
import { useFcm } from './hooks/useFcm';
import { ValenteProvider, useValente } from './valente/store';
import { rotaKey, type Ir, type Rota } from './valente/nav';
import { CapaceteImg, Logo } from './valente/ui/Capacete';
import TemaToggle from './valente/ui/TemaToggle';
import { InicioDesktop, InicioMobile } from './valente/pages/Inicio';
import AreaPage from './valente/pages/AreaPage';
import {
  AreasPagina, Big3Pagina, CicloPagina, GeneralPagina, HabitosPagina, PerfilPagina, RelatoriosPagina, RevisaoPagina,
} from './valente/pages/Outras';

export function useDesktop(): boolean {
  const q = '(min-width: 1024px)';
  const [d, setD] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const f = () => setD(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);
  return d;
}

export function Pagina({ rota, ir, desktop, fcm }: { rota: Rota; ir: Ir; desktop: boolean; fcm: ReturnType<typeof useFcm> }) {
  switch (rota.t) {
    case 'inicio': return desktop ? <InicioDesktop ir={ir} /> : <InicioMobile ir={ir} />;
    case 'biblioteca': return <LibraryPage />;
    case 'assistente': return <AssistantPage ir={ir} />;
    case 'rotina': return <div className="gv-page"><Rotina onNavigate={(id) => ir(id ? { t: 'area', id } : { t: 'areas' })} /></div>;
    case 'ciclo': return <CicloPagina ir={ir} />;
    case 'general': return <GeneralPagina ir={ir} />;
    case 'habitos': return <HabitosPagina />;
    case 'perfil': return <PerfilPagina fcm={fcm} />;
    case 'areas': return <AreasPagina ir={ir} />;
    case 'big3': return <Big3Pagina />;
    case 'relatorios': return <RelatoriosPagina ir={ir} />;
    case 'revisao': return <RevisaoPagina ir={ir} />;
    case 'mais': return <MaisPagina ir={ir} />;
    case 'area': return <AreaPage id={rota.id} foco={rota.foco} ir={ir} />;
  }
}

// Qual item do menu fica aceso para cada rota.
function itemAtivo(rota: Rota, desktop: boolean): string {
  if (rota.t === 'area') return 'areas';
  if (rota.t === 'revisao') return 'ciclo';
  if (rota.t === 'general' && desktop) return 'relatorios';
  // No celular, o que não cabe na barra fica dentro de Mais.
  if (!desktop && !MENU_MOBILE.some((m) => m.t === rota.t)) return 'mais';
  return rota.t;
}

const MENU_MOBILE: { t: Rota['t']; label: string; icon: React.ComponentType<{ size?: number }> }[] = [
  { t: 'inicio', label: 'Hoje', icon: Home },
  { t: 'rotina', label: 'Agenda', icon: CalendarDays },
  { t: 'ciclo', label: 'Semanas', icon: CalendarRange },
  { t: 'areas', label: 'Áreas', icon: LayoutGrid },
  { t: 'mais', label: 'Mais', icon: Menu },
];

const MENU_DESKTOP: { t: Rota['t']; label: string; icon: React.ComponentType<{ size?: number }> }[] = [
  { t: 'inicio', label: 'Hoje', icon: Home },
  { t: 'ciclo', label: 'Plano de 12 semanas', icon: CalendarRange },
  { t: 'areas', label: 'Áreas da Vida', icon: LayoutGrid },
  { t: 'biblioteca', label: 'Diário e arquivos', icon: BookOpen },
  { t: 'assistente', label: 'Assistente IA', icon: Sparkles },
  { t: 'rotina', label: 'Agenda semanal', icon: CalendarDays },
  { t: 'habitos', label: 'Hábitos', icon: Repeat },
  { t: 'big3', label: 'Big 3', icon: Target },
  { t: 'relatorios', label: 'Relatórios', icon: BarChart3 },
  { t: 'perfil', label: 'Perfil', icon: UserIcon },
];

function MaisPagina({ ir }: { ir: Ir }) {
  const { user } = useAuth();
  return <div className="gv-page space-y-5">
    <h1 className="text-2xl font-semibold">Mais</h1>
    <nav aria-label="Outras telas" className="grid gap-3">
      {MENU_DESKTOP.filter((m) => !MENU_MOBILE.some((x) => x.t === m.t)).map(({ t, label, icon: Icon }) => (
        <button key={t} className="gv-quick" onClick={() => ir({ t } as Rota)}><Icon size={20} /><span><strong>{label}</strong></span><ArrowUpRight size={16} /></button>
      ))}
    </nav>
    <div className="flex items-center justify-between gap-3"><span className="text-sm text-mute truncate">{user?.email}</span><TemaToggle /></div>
  </div>;
}

function Casca() {
  const { user } = useAuth();
  const { carregando, erro, aviso } = useValente();
  const desktop = useDesktop();
  const fcm = useFcm();
  const [rota, setRota] = useState<Rota>({ t: 'inicio' });
  const [bloqueado, setBloqueado] = useState(() => localStorage.getItem('isLocked') === 'true');
  const [settings, setSettings] = useState<any>(null);

  const ir: Ir = (r) => {
    setRota(r);
    window.scrollTo({ top: 0 });
  };

  useEffect(() => {
    if (!user) return;
    return onSnapshot(doc(db, 'users', user.uid), (d) => d.exists() && setSettings(d.data()));
  }, [user]);

  // Toque em SIM/NÃO na notificação push abre "/?action=sim|nao" — processa uma vez ao montar.
  useEffect(() => {
    if (!user) return;
    const action = new URLSearchParams(window.location.search).get('action');
    if (action !== 'sim' && action !== 'nao') return;
    window.history.replaceState({}, '', window.location.pathname);
    (async () => {
      try {
        const idToken = await user.getIdToken();
        const res = await fetch('/api/apply-daily-outcome', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
          body: JSON.stringify({ action }),
        });
        const result = await res.json();
        if (!res.ok) throw new Error(result?.error || 'Falha ao registrar check-in');
        alert(result.status === 'completed_yes' ? 'Dia concluído e registrado.' : 'Sem problemas. Os itens pendentes continuam no sistema.');
      } catch (error) {
        console.error('Erro ao registrar check-in:', error);
        alert('Não foi possível registrar sua resposta agora.');
      }
    })();
  }, [user]);

  const ativo = itemAtivo(rota, desktop);

  if (carregando) {
    return (
      <div className="min-h-screen bg-bg flex flex-col items-center justify-center gap-4 text-cyan">
        <CapaceteImg altura={72} />
        <p className="rotulo animate-pulse">Carregando posição</p>
      </div>
    );
  }

  return (
    <PlayerProvider desktop={desktop}>
    <div className="min-h-screen bg-bg text-ink flex">
      <AnimatePresence>
        {bloqueado && (
          <LockScreen
            userName={settings?.displayName || user?.displayName || 'Valente'}
            onUnlock={() => { setBloqueado(false); localStorage.setItem('isLocked', 'false'); }}
          />
        )}
      </AnimatePresence>

      {desktop && (
        <aside className="w-[220px] shrink-0 sticky top-0 h-screen border-r border-line bg-panel flex flex-col relative overflow-hidden">
          <div className="absolute inset-x-0 bottom-0 h-[45%] opacity-40 pointer-events-none" style={{ backgroundImage: "url(/img/fundo.jpg)", backgroundSize: "cover", backgroundPosition: "center bottom", maskImage: "linear-gradient(to top, #000 30%, transparent)", WebkitMaskImage: "linear-gradient(to top, #000 30%, transparent)" }} />
          <div className="p-5 border-b border-line">
            <Logo size={36} />
            <p className="rotulo mt-3" style={{ fontSize: 10 }}>Disciplina constrói liberdade.</p>
          </div>
          <nav className="flex-1 p-3 space-y-1 relative">
            {MENU_DESKTOP.map((m) => {
              const on = ativo === m.t;
              const Icon = m.icon;
              return (
                <button
                  key={m.t}
                  onClick={() => ir({ t: m.t } as Rota)}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-sm text-left cursor-pointer transition-colors border"
                  style={{ borderColor: on ? 'var(--color-line2)' : 'transparent', background: on ? 'var(--color-deep)' : 'transparent', color: on ? 'var(--color-cyan)' : 'var(--color-mute)' }}
                >
                  <Icon size={17} /><span className="text-[14px]">{m.label}</span>
                </button>
              );
            })}
          </nav>
          <div className="p-4 border-t border-line flex items-center justify-between gap-2 relative"><span className="text-xs text-mute truncate">{user?.email}</span><TemaToggle /></div>
        </aside>
      )}

      <main className="flex-1 min-w-0" style={{ paddingBottom: desktop ? 0 : 'calc(76px + env(safe-area-inset-bottom, 0px))' }}>
        {erro && <p role="alert" className="sticky top-2 z-50 m-4 p-3 border border-bad rounded-lg text-bad text-sm bg-panel">{erro}</p>}
        {!desktop && <div className="flex justify-between items-center px-4 py-3 border-b border-line"><Logo size={28} /><button aria-label="Perfil e ajustes" className="w-11 h-11 -mr-2 flex items-center justify-center text-mute cursor-pointer" onClick={() => ir({ t: 'perfil' })}><UserIcon size={20} /></button></div>}
        {/* Sem animação de saída: ela podia prender a tela anterior com o menu já na nova. */}
        <div key={rotaKey(rota)}><Pagina rota={rota} ir={ir} desktop={desktop} fcm={fcm} /></div>
      </main>

      <div role="status" className="fixed z-[60] inset-x-4 flex justify-center pointer-events-none" style={{ bottom: desktop ? 24 : 'calc(84px + env(safe-area-inset-bottom, 0px))' }}>
        {aviso && <span className="rounded-full border px-4 py-2 text-sm bg-panel shadow-xl num" style={{ borderColor: 'var(--color-ok)', color: 'var(--color-ink)' }}>✓ {aviso}</span>}
      </div>
      {!desktop && (
        <nav className="fixed bottom-0 inset-x-0 z-40 bg-panel border-t border-line safe-bottom grid grid-cols-5">
          {MENU_MOBILE.map((m) => {
            const on = ativo === m.t;
            const Icon = m.icon;
            const cor = on ? 'var(--color-cyan)' : 'var(--color-mute)';
            return (
              <button key={m.t} onClick={() => ir({ t: m.t } as Rota)} className="flex flex-col items-center justify-center gap-1 py-2.5 cursor-pointer" style={{ color: cor }}>
                <Icon size={20} />
                <span className="rotulo" style={{ fontSize: 10, color: cor }}>{m.label}</span>
              </button>
            );
          })}
        </nav>
      )}
    </div>
    </PlayerProvider>
  );
}

export default function App() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-bg flex flex-col items-center justify-center gap-4 text-cyan">
        <CapaceteImg altura={72} />
        <p className="rotulo animate-pulse">Iniciando sistema</p>
      </div>
    );
  }
  if (!user) return <Login />;

  return (
    <ValenteProvider key={user.uid}>
      <WorkspaceProvider><StudyBridgeProvider><Casca /></StudyBridgeProvider></WorkspaceProvider>
    </ValenteProvider>
  );
}
