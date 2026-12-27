import { Check } from 'lucide-react';
import type { useResumo } from '../useResumo';

const ROTULO = { 'em-andamento': 'Em andamento', agora: 'Agora', proxima: 'A seguir', 'sem-horario': 'Sem horário fixo', adiada: 'Ainda em aberto' };

/** Destaque da missão do horário. É só atalho: a lista completa continua logo abaixo. */
export function AgoraFaixa({ r }: { r: ReturnType<typeof useResumo> }) {
  const p = r.proxima;
  if (!p) return <section aria-label="Agora" className="painel-destaque px-4 py-3 text-[15px]">Todas as missões de hoje foram concluídas.</section>;
  const { missao: m, motivo } = p;
  const depois = r.missoes.find((x) => x.id !== m.id && x.estado === 'pendente' && x.inicio && m.inicio && x.inicio > m.inicio);
  return <section aria-label="Agora" className="painel-destaque px-4 py-3 flex items-center gap-3">
    <div className="flex-1 min-w-0">
      <p className="text-xs text-cyan num">{ROTULO[motivo]}{m.inicio ? ` · ${m.inicio}${m.fim ? `–${m.fim}` : ''}` : ''}</p>
      <p className="text-[17px] font-semibold leading-snug mt-0.5">{m.titulo}</p>
      {depois && <p className="text-xs text-mute num mt-0.5">Depois: {depois.inicio} {depois.titulo}</p>}
    </div>
    <button aria-label={`Concluir agora: ${m.titulo}`} className="gv-primary min-h-11 shrink-0 flex items-center gap-1.5" onClick={() => void r.mudarMissao(m.id, 'concluir', r.hoje).catch(() => undefined)}><Check size={16} />Concluir</button>
  </section>;
}
