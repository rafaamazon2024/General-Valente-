import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AREAS, AREA_POR_ID, COR, situacao, type AreaId } from '../areas';
import { evolucao, evolucaoIndicador, semanaAtual, type PontoEvolucao } from '../calc';
import type { useResumo } from '../useResumo';
import { Titulo } from './kit';

type R = ReturnType<typeof useResumo>;
type Modo = 'dias' | 'semanas';
const EIXO = { fill: 'var(--color-mute)', fontSize: 11 };
const TT = { background: 'var(--color-panel)', border: '1px solid var(--color-line2)', color: 'var(--color-ink)', borderRadius: 4, fontSize: 12 };
export const COR_LINHA: Record<AreaId, string> = {
  espiritual: '#a78bfa', comunicacao: '#f472b6', leitura: '#38bdf8', memorizacao: '#22d3ee',
  carreira: '#fbbf24', mindfulness: '#34d399', alimentacao: '#fb923c', esporte: '#f87171',
};

function Periodo({ modo, mudar }: { modo: Modo; mudar: (m: Modo) => void }) {
  return <div role="group" aria-label="Período do gráfico" className="flex gap-1">
    {([['dias', '14 dias'], ['semanas', '12 semanas']] as const).map(([m, l]) => <button key={m} aria-pressed={modo === m} onClick={() => mudar(m)} className="px-3 min-h-9 rounded-full border text-xs cursor-pointer" style={{ borderColor: modo === m ? 'var(--color-cyan)' : 'var(--color-line2)', color: modo === m ? 'var(--color-cyan)' : 'var(--color-mute)' }}>{l}</button>)}
  </div>;
}

/** Diz por que o gráfico está vazio, em vez de mostrar só a grade. */
function Aviso({ r, modo, vazio }: { r: R; modo: Modo; vazio: boolean }) {
  const antes = modo === 'semanas' && semanaAtual(r.config, r.hoje).aindaNaoComecou;
  const [, mes, dia] = r.config.ciclo_inicio.split('-');
  if (antes) return <p className="text-sm text-mute mt-2">O ciclo começa em {dia}/{mes}. As semanas aparecem a partir desse dia.</p>;
  if (vazio) return <p className="text-sm text-mute mt-2">Nada registrado neste período. Marque uma missão, prática ou indicador para o gráfico andar.</p>;
  return null;
}

/** Barras de execução: geral ou de uma área. */
export function EvolucaoBarras({ r, area, titulo = 'Evolução', altura = 200 }: { r: R; area?: AreaId; titulo?: string; altura?: number }) {
  const [modo, setModo] = useState<Modo>('dias');
  const dados = useMemo(() => evolucao(modo, r.config, r.logs, r.hoje, area), [modo, r.config, r.logs, r.hoje, area]);
  const cor = (d: PontoEvolucao) => (d.atual && !d.credito ? 'var(--color-line2)' : COR[situacao(d.pct)]);
  return <section className="painel p-4">
    <Titulo extra={<Periodo modo={modo} mudar={setModo} />}>{titulo}</Titulo>
    <div style={{ height: altura }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={dados} margin={{ left: -20, right: 4, top: 8 }}>
          <CartesianGrid stroke="var(--color-line)" vertical={false} />
          <XAxis dataKey="rotulo" tick={EIXO} axisLine={false} tickLine={false} interval={0} />
          <YAxis domain={[0, 100]} ticks={[0, 50, 100]} tick={EIXO} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={TT} cursor={{ fill: 'var(--color-line)', opacity: 0.4 }} labelFormatter={(_, p) => (p?.[0]?.payload as PontoEvolucao | undefined)?.titulo || ''} formatter={(v, _n, p) => [`${v}% · ${p.payload.planejado ? `${p.payload.feito} de ${p.payload.planejado} missões` : 'prática extra'}`, 'Execução']} />
          {/* Dia com 0% ganha um traço, para não parecer dia sem missão. */}
          <Bar dataKey="pct" radius={[2, 2, 0, 0]} minPointSize={(v) => (v === null || v === undefined ? 0 : 3)} isAnimationActive={false}>
            {dados.map((d) => <Cell key={d.titulo} fill={cor(d)} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
    <Aviso r={r} modo={modo} vazio={dados.every((d) => !d.credito)} />
  </section>;
}

/** Um indicador da área ao longo do tempo: soma, média ou último valor, conforme o tipo. */
export function EvolucaoIndicadores({ r, area }: { r: R; area: AreaId }) {
  const defs = AREA_POR_ID[area].metricas;
  const [key, setKey] = useState(() => defs.find((d) => r.metricas[r.hoje]?.valores[d.key])?.key || defs[0].key);
  const [modo, setModo] = useState<Modo>('dias');
  const def = defs.find((d) => d.key === key) || defs[0];
  const dados = useMemo(() => evolucaoIndicador(modo, r.config, r.metricas, r.hoje, def), [modo, r.config, r.metricas, r.hoje, def]);
  const unidade = def.tipo === 'check' ? (modo === 'dias' ? '' : ' dias') : def.tipo === 'escala' ? ' de 5' : def.unidade ? ` ${def.unidade}` : '';
  const max = def.tipo === 'escala' ? 5 : def.tipo === 'check' ? (modo === 'dias' ? 1 : 7) : 'auto';
  return <section className="painel p-4">
    <Titulo extra={<Periodo modo={modo} mudar={setModo} />}>Seus indicadores</Titulo>
    <label className="block text-sm mb-3">Indicador<select value={key} onChange={(e) => setKey(e.target.value)}>{defs.map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}</select></label>
    <div style={{ height: 180 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={dados} margin={{ left: -20, right: 4, top: 8 }}>
          <CartesianGrid stroke="var(--color-line)" vertical={false} />
          <XAxis dataKey="rotulo" tick={EIXO} axisLine={false} tickLine={false} interval={0} />
          <YAxis domain={[0, max]} tick={EIXO} axisLine={false} tickLine={false} allowDecimals={def.key === 'peso' || def.key === 'km' || def.key === 'sono_horas'} />
          <Tooltip contentStyle={TT} cursor={{ fill: 'var(--color-line)', opacity: 0.4 }} labelFormatter={(_, p) => p?.[0]?.payload?.titulo || ''} formatter={(v) => [def.tipo === 'check' && modo === 'dias' ? 'Feito' : `${v}${unidade}`, def.label]} />
          <Bar dataKey="valor" radius={[2, 2, 0, 0]} fill={COR_LINHA[area]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
    {dados.every((d) => d.valor === null) && <p className="text-sm text-mute mt-2">Nenhum registro de {def.label.toLowerCase()} neste período.</p>}
  </section>;
}

export function EvolucaoAreas({ r }: { r: R }) {
  const [modo, setModo] = useState<Modo>('dias');
  // Começa pelas áreas em que houve alguma missão concluída nos últimos 14 dias.
  const [sel, setSel] = useState<AreaId[]>(() => {
    const ativas = AREAS.filter((a) => evolucao('dias', r.config, r.logs, r.hoje, a.id).some((d) => d.credito)).map((a) => a.id);
    return ativas.length ? ativas : ['leitura', 'memorizacao', 'esporte'];
  });
  const dados = useMemo(() => {
    const linhas: Record<string, any>[] = evolucao(modo, r.config, r.logs, r.hoje).map((p) => ({ rotulo: p.rotulo, titulo: p.titulo }));
    for (const a of AREAS) evolucao(modo, r.config, r.logs, r.hoje, a.id, 7).forEach((p, i) => { linhas[i][a.id] = p.pct; });
    return linhas;
  }, [modo, r.config, r.logs, r.hoje]);
  const alternar = (id: AreaId) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  return <section className="painel p-4">
    <Titulo extra={<Periodo modo={modo} mudar={setModo} />}>Evolução por área</Titulo>
    <div className="flex gap-1.5 flex-wrap mb-3">
      {AREAS.map((a) => { const on = sel.includes(a.id); return <button key={a.id} aria-pressed={on} onClick={() => alternar(a.id)} className="px-2.5 min-h-9 rounded-full border text-xs cursor-pointer flex items-center gap-1.5" style={{ borderColor: on ? COR_LINHA[a.id] : 'var(--color-line2)', color: on ? 'var(--color-ink)' : 'var(--color-mute)' }}><span className="w-2 h-2 rounded-full" style={{ background: on ? COR_LINHA[a.id] : 'var(--color-line2)' }} />{a.curto}</button>; })}
    </div>
    <div style={{ height: 240 }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={dados} margin={{ left: -20, right: 8, top: 8 }}>
          <CartesianGrid stroke="var(--color-line)" vertical={false} />
          <XAxis dataKey="rotulo" tick={EIXO} axisLine={false} tickLine={false} interval={0} />
          <YAxis domain={[0, 100]} ticks={[0, 50, 100]} tick={EIXO} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={TT} labelFormatter={(_, p) => p?.[0]?.payload?.titulo || ''} formatter={(v, n) => [`${v}%`, AREA_POR_ID[n as AreaId]?.nome || n]} />
          {sel.map((id) => <Line key={id} type="linear" dataKey={id} stroke={COR_LINHA[id]} strokeWidth={2} dot={{ r: 2.5 }} connectNulls={false} isAnimationActive={false} />)}
        </LineChart>
      </ResponsiveContainer>
    </div>
    {modo === 'dias' && <p className="text-xs text-mute mt-2">Cada ponto soma os 7 dias anteriores, contando o próprio dia.</p>}
    <Aviso r={r} modo={modo} vazio={sel.length > 0 && dados.every((d) => sel.every((id) => !d[id]))} />
  </section>;
}
