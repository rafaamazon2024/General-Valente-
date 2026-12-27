import { useState, type FormEvent } from 'react';
import { ArrowUpRight, Plus, Table2, Trash2 } from 'lucide-react';
import { DIAS_CICLO, parseData, somaDias } from '../calc';
import { AREAS } from '../areas';
import { idDaPlanilha, linkSeguro } from '../links';
import type { Ir } from '../nav';
import type { useResumo } from '../useResumo';
import { PlanilhaDados } from './PlanilhaDados';
import { Barra, Botao, Pct, Titulo } from './kit';

type R = ReturnType<typeof useResumo>;
const curta = (s: string) => parseData(s).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });

export function CicloCard({ r, ir }: { r: R; ir: Ir }) {
  const { ciclo_inicio: inicio, planilhas = [], ciclosAnteriores = [] } = r.config;
  const visiveis = planilhas.filter((p) => p.ciclo === 'todos' || p.ciclo === inicio);
  const [aberto, setAberto] = useState(false);
  const [titulo, setTitulo] = useState('');
  const [url, setUrl] = useState('');
  const [todos, setTodos] = useState(false);
  const [area, setArea] = useState('');
  const [vendo, setVendo] = useState('');
  const [erro, setErro] = useState('');
  const adicionar = (e: FormEvent) => {
    e.preventDefault();
    const seguro = linkSeguro(url);
    if (!seguro) { setErro('Cole um link completo, começando com https://'); return; }
    void r.salvarConfig({ planilhas: [...planilhas, { id: crypto.randomUUID(), titulo: titulo.trim(), url: seguro, ciclo: todos ? 'todos' : inicio, area }] });
    setTitulo(''); setUrl(''); setTodos(false); setArea(''); setErro(''); setAberto(false);
  };
  return (
    <section className="painel-destaque p-4">
      <Titulo extra={<Pct v={r.execSemana.pct} className="text-2xl font-semibold" />}>Ciclo {ciclosAnteriores.length + 1} · Semana {r.semana.n} de 12</Titulo>
      <Barra pct={r.execSemana.pct} alt={5} />
      <div className="flex justify-between gap-3 mt-2 text-sm text-mute"><span className="num">{curta(inicio)} a {curta(somaDias(inicio, DIAS_CICLO - 1))}</span><button className="gv-link" onClick={() => ir({ t: 'ciclo' })}>Ver plano →</button></div>
      <details className="mt-3"><summary className="text-sm font-medium cursor-pointer py-1">Planilhas do ciclo ({visiveis.length})</summary>
      <div className="flex justify-end mt-2"><Botao onClick={() => { setAberto(!aberto); setErro(''); }}><Plus size={12} className="inline mr-1" />Planilha</Botao></div>
      {!visiveis.length && !aberto && <p className="text-sm text-mute mt-2">Adicione os links das suas tabelas para abrir daqui.</p>}
      {visiveis.length > 0 && <ul className="mt-2 divide-y divide-line">{visiveis.map((p) => (
        <li key={p.id}><div className="flex items-center gap-2">
          <a href={linkSeguro(p.url) || undefined} target="_blank" rel="noopener noreferrer" className="flex-1 min-w-0 min-h-11 flex items-center gap-2 text-sm text-cyan"><Table2 size={16} className="shrink-0" /><span className="truncate">{p.titulo}</span><ArrowUpRight size={13} className="shrink-0" /></a>
          {idDaPlanilha(p.url) && <button aria-expanded={vendo === p.id} aria-label={`Ver dados de ${p.titulo}`} onClick={() => setVendo(vendo === p.id ? '' : p.id)} className="min-h-9 px-3 rounded-full border border-line2 text-xs cursor-pointer shrink-0">{vendo === p.id ? 'Fechar' : 'Ver dados'}</button>}
          <button aria-label={`Remover planilha ${p.titulo}`} onClick={() => void r.salvarConfig({ planilhas: planilhas.filter((x) => x.id !== p.id) })} className="w-10 h-10 flex items-center justify-center text-mute hover:text-bad cursor-pointer"><Trash2 size={15} /></button></div>
          {vendo === p.id && <PlanilhaDados p={p} r={r} />}
        </li>))}</ul>}
      {aberto && <form onSubmit={adicionar} className="mt-3 space-y-3">
        <label className="block">Nome<input required maxLength={80} value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: Controle de treinos" /></label>
        <label className="block">Link da planilha<input required type="text" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://docs.google.com/spreadsheets/..." /></label>
        <label className="block">Mostrar também na área<select value={area} onChange={(e) => setArea(e.target.value)}><option value="">Nenhuma</option>{AREAS.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}</select></label>
        <label className="flex gap-2 items-center text-sm"><input type="checkbox" checked={todos} onChange={(e) => setTodos(e.target.checked)} />Mostrar em todos os ciclos</label>
        {erro && <p role="alert" className="text-sm text-bad">{erro}</p>}
        <button className="gv-primary">Salvar planilha</button>
      </form>}
      </details>
    </section>
  );
}
