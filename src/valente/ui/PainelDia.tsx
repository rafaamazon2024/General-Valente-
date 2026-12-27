import { useEffect, useState, type FormEvent } from 'react';
import { ArrowUpRight, Check, ChevronDown, Music, Pause, Play } from 'lucide-react';
import { AREA_POR_ID, COR, missoesDoDia } from '../areas';
import { DIAS_SEMANA, diaDe, execucaoDia, parseData, semanaDoDia } from '../calc';
import { etapasDaNota } from '../etapas';
import { embedSpotify } from '../links';
import { usePlayer } from '../player';
import type { Ir } from '../nav';
import type { MissaoComEstado, useResumo } from '../useResumo';
import { Barra, Botao, Pct, Titulo, Vazio } from './kit';

type R = ReturnType<typeof useResumo>;

export const ESTADO_ROTULO: Record<string, string> = {
  pendente: 'Pendente', iniciada: 'Em andamento', adiada: 'Adiada', feita: 'Concluída',
};
export const ESTADO_COR: Record<string, string> = {
  pendente: '#8493a5', iniciada: '#22d3ee', adiada: '#fbbf24', feita: '#34d399',
};

// Missões cuja prática do dia já existe dentro da área.
const PRATICA: Record<string, string> = {
  academia: 'Abrir treino do dia',
  comunicacao: 'Abrir roteiro do dia',
  memorizacao: 'Abrir treino de memória',
  leitura_aprofundada: 'Abrir livro atual',
  alimentacao_dia: 'Registrar refeições',
};

function Quadrado({ feito, rotulo, onClick, disabled, pequeno }: { feito: boolean; rotulo: string; onClick: () => void; disabled?: boolean; pequeno?: boolean }) {
  return (
    <button aria-label={rotulo} aria-pressed={feito} disabled={disabled} onClick={onClick} className="w-9 h-9 -m-1.5 shrink-0 flex items-center justify-center cursor-pointer disabled:cursor-default disabled:opacity-50">
      <span className={`${pequeno ? 'w-5 h-5' : 'w-6 h-6'} rounded-sm border flex items-center justify-center`} style={{ borderColor: feito ? COR.otimo : 'var(--color-line2)', background: feito ? `${COR.otimo}25` : 'transparent' }}>
        {feito && <Check size={pequeno ? 13 : 15} color={COR.otimo} />}
      </span>
    </button>
  );
}

/** Botões e formulário de música de uma etapa ou missão. */
export function Musica({ chave, rotulo, r, children }: { chave: string; rotulo: string; r: Pick<R, 'config' | 'salvarConfig'>; children?: React.ReactNode }) {
  const { tocar, atual } = usePlayer();
  const salvo = r.config.musicas?.[chave] || '';
  const embed = salvo ? embedSpotify(salvo) : null;
  const [aberto, setAberto] = useState(false);
  const [link, setLink] = useState(salvo);
  const [erro, setErro] = useState('');
  useEffect(() => setLink(salvo), [salvo]);
  const gravar = (e: FormEvent) => {
    e.preventDefault();
    if (!embedSpotify(link)) { setErro('Cole o link de compartilhar do Spotify, começando com https://open.spotify.com/'); return; }
    setErro(''); setAberto(false);
    void r.salvarConfig({ musicas: { [chave]: link.trim() } });
  };
  const remover = () => { setAberto(false); setLink(''); setErro(''); void r.salvarConfig({ musicas: { [chave]: '' } }); };
  const tocando = Boolean(embed && atual?.embed === embed && atual.rotulo === rotulo);
  return (
    <>
      <div className="flex items-center gap-2">
        {children}
        {embed && chave !== 'hoje' && <button onClick={() => tocar({ embed, rotulo })} aria-label={`Tocar música de ${rotulo}`} className="min-h-9 px-2.5 flex items-center gap-1.5 rounded-full border text-xs cursor-pointer shrink-0" style={{ borderColor: 'var(--color-cyan)', color: 'var(--color-cyan)' }}><Play size={12} />{tocando ? 'Aberta' : 'Tocar'}</button>}
        <button onClick={() => { setAberto(!aberto); setErro(''); }} aria-expanded={aberto} aria-label={`${embed ? 'Trocar' : 'Adicionar'} música de ${rotulo}`} className="w-9 h-9 flex items-center justify-center text-mute hover:text-cyan cursor-pointer shrink-0"><Music size={16} /></button>
      </div>
      {aberto && <form onSubmit={gravar} className="py-2 space-y-2">
        <label className="block text-sm">Link do Spotify<input type="text" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://open.spotify.com/playlist/..." /></label>
        {erro && <p role="alert" className="text-sm text-bad">{erro}</p>}
        <div className="flex gap-2 items-center"><button className="gv-primary">Salvar música</button>{salvo && <button type="button" className="gv-link px-2 py-2" onClick={remover}>Remover</button>}</div>
      </form>}
    </>
  );
}

export function MissaoLinha({ m, r, ir, data }: { m: MissaoComEstado; r: R; ir?: Ir; data?: string }) {
  const dia = data || r.hoje;
  const editavel = dia === r.hoje;
  const [aberta, setAberta] = useState(false);
  const feita = m.estado === 'feita';
  const area = AREA_POR_ID[m.area];
  const etapas = etapasDaNota(m.id, m.nota, m.fim);
  const ids = etapas.map((e) => e.id);
  const marcadas = r.logs[dia]?.feitos || [];
  const etapaFeita = (id: string) => feita || marcadas.includes(id);
  const prontas = ids.filter(etapaFeita).length;
  const mudar = (acao: 'concluir' | 'iniciar' | 'adiar' | 'reabrir') => r.mudarMissao(m.id, acao, dia).catch(() => undefined);
  return (
    <div className="border-b border-line last:border-0">
      <div className="flex items-center gap-3 py-3">
        <Quadrado feito={feita} disabled={!editavel} rotulo={`${feita ? 'Reabrir' : 'Concluir'} ${m.titulo}`} onClick={() => mudar(feita ? 'reabrir' : 'concluir')} />
        <button className="flex-1 min-w-0 text-left cursor-pointer" aria-expanded={aberta} onClick={() => setAberta(!aberta)}>
          <span className={`block text-[15px] leading-tight ${feita ? 'text-mute line-through' : 'text-ink'}`}>{m.titulo}</span>
          <span className="flex items-center gap-2 mt-1 flex-wrap">
            <span className="rotulo" style={{ fontSize: 10 }}>{area.curto}</span>
            {m.inicio && <span className="rotulo num" style={{ fontSize: 10 }}>{m.inicio}</span>}
            {m.duracao ? <span className="rotulo num" style={{ fontSize: 10 }}>{m.duracao} min</span> : null}
            {ids.length > 0 && <span className="rotulo num" style={{ fontSize: 10 }}>{prontas}/{ids.length} etapas</span>}
            {(editavel || feita) && <span className="rotulo" style={{ fontSize: 10, color: ESTADO_COR[m.estado] }}>{ESTADO_ROTULO[m.estado]}</span>}
          </span>
        </button>
        <ChevronDown size={18} aria-hidden="true" className={`text-mute shrink-0 transition-transform ${aberta ? 'rotate-180' : ''}`} />
      </div>
      {aberta && (
        <div className="pb-4 sm:pl-9 space-y-3">
          {etapas.length > 0 ? (
            <ul aria-label={`Etapas de ${m.titulo}`} className="border border-line rounded-lg px-3 divide-y divide-line">
              {etapas.map((e) => (
                <li key={e.id} className="py-1">
                  <Musica chave={e.id} rotulo={e.titulo} r={r}>
                    <Quadrado pequeno feito={etapaFeita(e.id)} disabled={!editavel} rotulo={`${etapaFeita(e.id) ? 'Desmarcar' : 'Concluir'} etapa ${e.titulo}`} onClick={() => void r.mudarEtapa(m.id, ids, e.id)} />
                    <span className={`flex-1 min-w-0 text-sm ml-1 ${etapaFeita(e.id) ? 'text-mute line-through' : ''}`}>{e.titulo}</span>
                    <span className="num text-xs text-mute shrink-0">{e.horario ? `${e.horario}${e.minutos ? ' · ' : ''}` : ''}{e.minutos ? `${e.minutos} min` : ''}</span>
                  </Musica>
                </li>
              ))}
            </ul>
          ) : (
            <Musica chave={m.id} rotulo={m.titulo} r={r}><p className="flex-1 min-w-0 text-sm text-mute leading-relaxed">{m.nota || 'Sem instruções. Edite este bloco na agenda.'}</p></Musica>
          )}
          <div className="flex gap-2 flex-wrap">
            {ir && <Botao onClick={() => ir({ t: 'area', id: m.area, foco: m.id in PRATICA })}>{PRATICA[m.id] || `Abrir ${area.nome}`}<ArrowUpRight size={12} className="inline ml-1" /></Botao>}
            {editavel && !feita && m.estado !== 'iniciada' && <Botao onClick={() => mudar('iniciar')}><Play size={12} className="inline mr-1" />Iniciar</Botao>}
            {editavel && !feita && m.estado !== 'adiada' && <Botao onClick={() => mudar('adiar')}><Pause size={12} className="inline mr-1" />Adiar</Botao>}
            {editavel && !feita && m.estado !== 'pendente' && <Botao onClick={() => mudar('reabrir')}>Voltar a pendente</Botao>}
          </div>
        </div>
      )}
    </div>
  );
}

type Filtro = 'todas' | 'pendentes' | 'andamento' | 'concluidas';
const FILTROS: [Filtro, string][] = [['todas', 'Todas'], ['pendentes', 'Pendentes'], ['andamento', 'Em andamento'], ['concluidas', 'Concluídas']];

export function PainelDia({ r, ir }: { r: R; ir: Ir }) {
  const [data, setData] = useState(r.hoje);
  const [filtro, setFiltro] = useState<Filtro>('todas');
  useEffect(() => setData(r.hoje), [r.hoje]);
  const ehHoje = data === r.hoje;
  const missoes: MissaoComEstado[] = missoesDoDia(diaDe(data), r.config.rotina).map((m) => ({ ...m, estado: r.estadoMissao(m.id, data) }));
  const exec = execucaoDia(data, r.logs, r.config.rotina);
  const ativo = ehHoje ? filtro : 'todas';
  const lista = missoes.filter((m) => ativo === 'todas'
    || (ativo === 'pendentes' && (m.estado === 'pendente' || m.estado === 'adiada'))
    || (ativo === 'andamento' && m.estado === 'iniciada')
    || (ativo === 'concluidas' && m.estado === 'feita'));
  const nome = parseData(data).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <section className="painel p-4">
      <Titulo extra={<Pct v={data > r.hoje ? null : exec.pct} className="text-2xl font-semibold" />}>O que fazer {ehHoje ? 'hoje' : 'no dia'}</Titulo>
      <div role="group" aria-label="Dia da semana" className="grid grid-cols-7 gap-1 mb-3">
        {semanaDoDia(r.hoje).map((d, i) => {
          const on = d === data;
          return (
            <button key={d} aria-pressed={on} aria-label={parseData(d).toLocaleDateString('pt-BR', { weekday: 'long' })} onClick={() => setData(d)} className="min-h-12 rounded-md border text-center cursor-pointer min-w-0" style={{ borderColor: on ? 'var(--color-cyan)' : 'var(--color-line)', background: on ? 'var(--color-deep)' : 'transparent', color: on ? 'var(--color-cyan)' : undefined }}>
              <span className="block text-xs">{DIAS_SEMANA[i].label}</span>
              <span className={`block num text-sm ${d === r.hoje ? 'font-bold underline underline-offset-4' : ''}`}>{Number(d.slice(8))}</span>
            </button>
          );
        })}
      </div>
      <p className="text-sm text-mute mb-3 num">{nome.charAt(0).toUpperCase() + nome.slice(1)} · {data > r.hoje ? `${missoes.length} missões previstas` : `${exec.feito} de ${exec.planejado} concluídas`}</p>
      {data <= r.hoje && <Barra pct={exec.pct} alt={5} />}
      {ehHoje ? (
        <div className="flex gap-1.5 mt-4 flex-wrap">
          {FILTROS.map(([k, l]) => <button key={k} aria-pressed={filtro === k} onClick={() => setFiltro(k)} className="rotulo px-2.5 py-2 rounded-sm border cursor-pointer" style={{ borderColor: 'var(--color-line2)', background: filtro === k ? 'var(--color-panel2)' : 'transparent', color: filtro === k ? 'var(--color-cyan)' : undefined }}>{l}</button>)}
        </div>
      ) : <p className="text-xs text-mute mt-3">O check fica liberado só no próprio dia. <button className="gv-link" onClick={() => setData(r.hoje)}>Voltar para hoje</button></p>}
      <div className="mt-2">
        {lista.length === 0 ? <Vazio>Nenhuma missão {ativo === 'todas' ? 'prevista neste dia' : 'neste filtro'}.</Vazio> : lista.map((m) => <MissaoLinha key={`${data}-${m.id}`} m={m} r={r} ir={ir} data={data} />)}
      </div>
      <button className="gv-link mt-3 py-2" onClick={() => ir({ t: 'rotina' })}>Editar agenda semanal →</button>
    </section>
  );
}
