import { createContext, useContext, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface Faixa { embed: string; rotulo: string }
interface PlayerCtx { atual: Faixa | null; tocar: (f: Faixa) => void; parar: () => void }

const Ctx = createContext<PlayerCtx>({ atual: null, tocar: () => undefined, parar: () => undefined });
export const usePlayer = () => useContext(Ctx);

/** Fica fora das páginas para a música não parar quando você troca de tela. */
export function PlayerProvider({ children, desktop }: { children: ReactNode; desktop: boolean }) {
  const [atual, setAtual] = useState<Faixa | null>(null);
  return <Ctx.Provider value={{ atual, tocar: setAtual, parar: () => setAtual(null) }}>
    {children}
    {/* Espaço para o player não cobrir o fim da página. */}
    {atual && <div aria-hidden="true" style={{ height: desktop ? 230 : 150 }} />}
    {atual && <section aria-label="Player de música" className="fixed z-50 left-2 right-2 lg:left-auto lg:right-5 lg:w-[380px] painel p-2 shadow-2xl" style={{ bottom: desktop ? 20 : 'calc(72px + env(safe-area-inset-bottom, 0px))', borderRadius: 14 }}>
      <div className="flex items-center justify-between gap-2 px-1 pb-1">
        <span className="text-xs text-mute truncate">{atual.rotulo}</span>
        <button aria-label="Fechar player" onClick={() => setAtual(null)} className="w-9 h-9 flex items-center justify-center text-mute cursor-pointer shrink-0"><X size={18} /></button>
      </div>
      <iframe key={atual.embed} title={`Spotify: ${atual.rotulo}`} src={atual.embed} width="100%" height={desktop ? 152 : 80} style={{ border: 0, borderRadius: 12, display: 'block' }} allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" />
    </section>}
  </Ctx.Provider>;
}
