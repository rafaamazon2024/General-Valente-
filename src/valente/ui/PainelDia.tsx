import { useEffect, useState, type FormEvent } from 'react';
import { ArrowUpRight, Check, ChevronDown, Music, Pause, Play, Star } from 'lucide-react';
import { AREA_POR_ID, COR, missoesDoDia } from '../areas';
import { DIAS_SEMANA, ESSENCIAIS_PADRAO, MAX_ESSENCIAIS, diaCumprido, diaDe, essenciaisDoDia, execucaoDia, parseData, semanaDoDia } from '../calc';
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

export function MissaoLinha({ m, r, ir, data, essencial }: { m: MissaoComEstado; r: R; ir?: Ir; data?: string; essencial?: boolean }) {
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
          <span className={`block text-[15px] leading-tight ${feita ? 'text-mute line-through' : 'text-ink'}`}>{m.titulo}{essencial && <Star size={13} aria-label="Essencial" className="inline ml-1.5 -mt-0.5" style={{ color: 'var(--color-warn)' }} />}</span>
          <span className="flex items-center gap-2 mt-1 flex-wrap">
            <span className="rotulo" style={{ fontSize: 10 }}>{area.curto}</span>
            {m.inicio && <span className="rotulo num" style={{ fontSize: 10 }}>{m.inicio}</span>}
            {m.duracao ? <span className="rotulo num" style={{ fontSize: 10 }}>{m.duracao} min</span> : null}
            {ids.length > 0 && <span className="rotulo num" style={{ fontSize: 10 }}>{prontas}/{ids.length} etapas</span>}
            {(feita || (editavel && m.estado !== 'pendente')) && <span className="rotulo" style={{ fontSize: 10, color: ESTADO_COR[m.estado] }}>{ESTADO_ROTULO[m.estado]}</span>}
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

const PERIODOS: [string, (inicio?: string) => boolean][] = [
  ['Manhã', (h) => Boolean(h && h < '12:00')],
  ['Tarde', (h) => Boolean(h && h >= '12:00' && h < '18:00')],
  ['Noite', (h) => Boolean(h && h >= '18:00')],
  ['Sem horário fixo', (h) => !h],
];

function EscolherEssenciais({ r, fechar }: { r: R; fechar: () => void }) {
  const todas = new Map(DIAS_SEMANA.flatMap(({ dia }) => missoesDoDia(dia, r.config.rotina)).map((m) => [m.id, m]));
  const [sel, setSel] = useState<string[]>(() => (r.config.essenciais?.length ? r.config.essenciais : ESSENCIAIS_PADRAO).filter((id) => todas.has(id)));
  return <fieldset className="border border-line rounded-lg p-3 mb-3">
    <legend className="text-sm px-1">Escolha até {MAX_ESSENCIAIS} essenciais</legend>
    <p className="text-xs text-mute mb-2">No dia em que uma delas não estiver na agenda, entra a próxima missão no lugar.</p>
    <div className="grid sm:grid-cols-2 gap-x-4">{[...todas.values()].sort((a, b) => (a.inicio || '99').localeCompare(b.inicio || '99')).map((m) => (
      <label key={m.id} className="flex items-center gap-2 min-h-10 text-sm"><input type="checkbox" checked={sel.includes(m.id)} disabled={!sel.includes(m.id) && sel.length >= MAX_ESSENCIAIS} onChange={(e) => setSel(e.target.checked ? [...sel, m.id] : sel.filter((x) => x !== m.id))} />{m.titulo}</label>
    ))}</div>
    <div className="flex gap-2 mt-3"><button className="gv-primary" disabled={!sel.length} onClick={() => { void r.salvarConfig({ essenciais: sel }); fechar(); }}>Salvar essenciais</button><Botao onClick={fechar}>Cancelar</Botao></div>
  </fieldset>;
}

/** Dia inteiro numa lista só. `children` entra depois das missões, apenas no dia de hoje. */
export function PainelDia({ r, ir, children }: { r: R; ir: Ir; children?: React.ReactNode }) {
  const [data, setData] = useState(r.hoje);
  const [escolhendo, setEscolhendo] = useState(false);
  useEffect(() => setData(r.hoje), [r.hoje]);
  const ehHoje = data === r.hoje;
  const missoes: MissaoComEstado[] = missoesDoDia(diaDe(data), r.config.rotina).map((m) => ({ ...m, estado: r.estadoMissao(m.id, data) }));
  const exec = execucaoDia(data, r.logs, r.config.rotina);
  const essenciais = essenciaisDoDia(data, r.config);
  const essFeitas = essenciais.filter((id) => missoes.find((m) => m.id === id)?.estado === 'feita').length;
  const cumprido = diaCumprido(data, r.config, r.logs);
  const abertas = missoes.filter((m) => m.estado !== 'feita');
  const feitas = missoes.filter((m) => m.estado === 'feita');
  const nome = parseData(data).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  const linha = (m: MissaoComEstado) => <MissaoLinha key={`${data}-${m.id}`} m={m} r={r} ir={ir} data={data} essencial={essenciais.includes(m.id)} />;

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
      <p className="text-sm text-mute num">{nome.charAt(0).toUpperCase() + nome.slice(1)} · {data > r.hoje ? `${missoes.length} missões previstas` : `${exec.feito} de ${exec.planejado} concluídas`}</p>
      {data <= r.hoje && <>
        <div className="mt-2"><Barra pct={exec.pct} alt={5} /></div>
        <p className="text-sm mt-2 flex items-center gap-1.5 flex-wrap"><Star size={14} aria-hidden="true" style={{ color: 'var(--color-warn)' }} />
          {cumprido ? <span className="text-ok">Dia cumprido</span> : <span className="num">{essFeitas} de {essenciais.length} essenciais para cumprir o dia</span>}
          {ehHoje && <button className="gv-link py-1" aria-expanded={escolhendo} onClick={() => setEscolhendo(!escolhendo)}>Trocar</button>}
        </p>
      </>}
      {ehHoje && escolhendo && <EscolherEssenciais r={r} fechar={() => setEscolhendo(false)} />}
      {!ehHoje && <p className="text-xs text-mute mt-3">O check fica liberado só no próprio dia. <button className="gv-link" onClick={() => setData(r.hoje)}>Voltar para hoje</button></p>}
      {missoes.length === 0 && <Vazio>Nenhuma missão prevista neste dia.</Vazio>}
      {PERIODOS.map(([titulo, cabe]) => {
        const lista = abertas.filter((m) => cabe(m.inicio));
        return lista.length > 0 && <div key={titulo} className="mt-4"><h3 className="text-sm font-medium text-cyan">{titulo}</h3>{lista.map(linha)}</div>;
      })}
      {ehHoje && children && <div className="mt-5">{children}</div>}
      {feitas.length > 0 && <div className="mt-5"><h3 className="text-sm font-medium text-ok num">Concluídas ({feitas.length})</h3>{feitas.map(linha)}</div>}
      <button className="gv-link mt-3 py-2" onClick={() => ir({ t: 'rotina' })}>Editar agenda semanal →</button>
    </section>
  );
}
