import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useAuth } from '../../components/AuthContext';
import type { AreaId } from '../areas';
import { idDaPlanilha, linkSeguro, type Planilha } from '../links';
import type { useResumo } from '../useResumo';
import { Botao, Titulo, Vazio } from './kit';

type R = Pick<ReturnType<typeof useResumo>, 'config' | 'salvarConfig'>;
interface Dados { titulo: string; abas: string[]; aba: string; linhas: string[][]; cortada: boolean }

/** Lê uma aba do Google Sheets e mostra como tabela. Só leitura. */
export function PlanilhaDados({ p, r }: { p: Planilha; r: R }) {
  const { user } = useAuth();
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState('');
  const [lendo, setLendo] = useState(false);
  const pedido = useRef(0);
  const ler = useCallback(async (aba?: string) => {
    if (!user) return;
    const n = ++pedido.current;
    setLendo(true); setErro('');
    try {
      const res = await fetch('/api/sheets', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await user.getIdToken()}` },
        body: JSON.stringify({ url: p.url, aba }), signal: AbortSignal.timeout(30000),
      });
      const corpo = await res.json().catch(() => null);
      if (!res.ok || !corpo) throw new Error(corpo?.error || 'O servidor de planilhas não respondeu.');
      if (n === pedido.current) setDados(corpo);
    } catch (e) {
      if (n === pedido.current) setErro(e instanceof Error && e.name === 'Error' ? e.message : 'Não foi possível ler a planilha. Verifique a conexão.');
    } finally { if (n === pedido.current) setLendo(false); }
  }, [user, p.url]);
  // Só recarrega quando muda a planilha; trocar de aba já faz a própria leitura.
  const abaSalva = useRef(p.aba); abaSalva.current = p.aba;
  useEffect(() => { void ler(abaSalva.current); return () => { pedido.current++; }; }, [ler]);

  const trocar = (aba: string) => {
    void r.salvarConfig({ planilhas: (r.config.planilhas || []).map((x) => (x.id === p.id ? { ...x, aba } : x)) });
    void ler(aba);
  };
  const colunas = Math.max(0, ...(dados?.linhas.map((l) => l.length) || []));
  const [cabecalho, ...corpo] = dados?.linhas || [];
  const celulas = (l: string[]) => Array.from({ length: colunas }, (_, i) => l[i] || '');
  return <div className="space-y-2 pb-3">
    <div className="flex flex-wrap items-end gap-2">
      {dados && dados.abas.length > 1 && <label className="flex-1 min-w-[140px] text-sm">Aba<select value={dados.aba} disabled={lendo} onChange={(e) => trocar(e.target.value)}>{dados.abas.map((a) => <option key={a}>{a}</option>)}</select></label>}
      <Botao disabled={lendo} onClick={() => void ler(dados?.aba || p.aba)}><RefreshCw size={12} className={`inline mr-1 ${lendo ? 'animate-spin' : ''}`} />{lendo ? 'Lendo…' : 'Atualizar'}</Botao>
    </div>
    {erro && <p role="alert" className="text-sm text-bad break-words">{erro}</p>}
    {dados && (cabecalho ? <div tabIndex={0} role="region" aria-label={`Dados de ${p.titulo}`} className="overflow-auto max-h-80 border border-line rounded-lg">
      <table className="text-sm w-max min-w-full border-collapse">
        <thead><tr>{celulas(cabecalho).map((c, i) => <th key={i} scope="col" className="sticky top-0 bg-panel2 text-left font-medium px-3 py-2 whitespace-nowrap">{c}</th>)}</tr></thead>
        <tbody>{corpo.map((l, i) => <tr key={i} className="border-t border-line">{celulas(l).map((c, j) => <td key={j} className="px-3 py-2 num max-w-[260px] truncate" title={c}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div> : <Vazio>Esta aba está vazia.</Vazio>)}
    {dados?.cortada && <p className="text-xs text-mute">Mostrando as primeiras 200 linhas. Abra a planilha para ver o resto.</p>}
  </div>;
}

/** Planilhas ligadas a uma área, dentro da página dela. */
export function PlanilhasDaArea({ area, r }: { area: AreaId; r: R }) {
  const lista = (r.config.planilhas || []).filter((p) => p.area === area && idDaPlanilha(p.url) && (p.ciclo === 'todos' || p.ciclo === r.config.ciclo_inicio));
  return <>{lista.map((p) => <section key={p.id} className="painel p-4">
    <Titulo extra={<a className="gv-link" href={linkSeguro(p.url) || undefined} target="_blank" rel="noopener noreferrer">Abrir no Sheets</a>}>{p.titulo}</Titulo>
    <PlanilhaDados p={p} r={r} />
  </section>)}</>;
}
