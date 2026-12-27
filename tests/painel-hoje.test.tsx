import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { chaveSemana, ciclosEncerrados, diaCumprido, essenciaisDoDia, evolucao, sequencia, inicioVigente, semanaDoDia, semanasDoCiclo } from '../src/valente/calc';
import { etapasDaNota, mudancaDaEtapa } from '../src/valente/etapas';
import { embedSpotify, linkSeguro } from '../src/valente/links';
import { areaDoBloco } from '../src/valente/areas';
import { atrasada, paraHoje } from '../src/valente/workspace';
import { ROTINA } from '../src/config/rotinaSeed';
import { Musica } from '../src/valente/ui/PainelDia';
import { ultimoSpotify } from '../src/valente/ui/PlaylistCard';

vi.mock('../src/firebase', () => ({}));
vi.mock('../src/components/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
afterEach(cleanup);

describe('renovação do ciclo', () => {
  it('começa o ciclo seguinte no dia em que o anterior completa 12 semanas', () => {
    expect(inicioVigente('2026-09-28', '2026-12-20')).toBe('2026-09-28');
    expect(inicioVigente('2026-09-28', '2026-12-21')).toBe('2026-12-21');
    expect(inicioVigente('2026-09-28', '2027-03-15')).toBe('2027-03-15');
    expect(inicioVigente('2027-01-04', '2026-12-26')).toBe('2027-01-04');
  });
  it('mantém o ciclo encerrado e não mistura as semanas', () => {
    expect(ciclosEncerrados('2026-09-28', '2026-12-21')).toEqual([{ inicio: '2026-09-28', fim: '2026-12-20' }]);
    expect(ciclosEncerrados('2026-09-28', '2026-10-05')).toEqual([{ inicio: '2026-09-28', fim: '2026-10-04' }]);
    const mapa = { '1': 'antigo', '2026-12-21_1': 'novo' };
    expect(semanasDoCiclo(mapa, '2026-09-28', '2026-09-28')).toEqual({ '1': 'antigo' });
    expect(semanasDoCiclo(mapa, '2026-12-21', '2026-09-28')).toEqual({ '1': 'novo' });
    expect(chaveSemana('2026-09-28', 13)).toBe('2026-12-21_1');
  });
  it('junta um recomeço de até duas semanas ao ciclo anterior', () => {
    expect(ciclosEncerrados('2026-09-28', '2026-12-28')).toEqual([{ inicio: '2026-09-28', fim: '2026-12-27' }]);
    expect(ciclosEncerrados('2026-09-28', '2027-01-04')).toHaveLength(1);
    expect(ciclosEncerrados('2026-09-28', '2027-01-05')).toHaveLength(2);
    expect(ciclosEncerrados('2026-12-28', '2027-03-22')).toEqual([{ inicio: '2026-12-28', fim: '2027-03-21' }]);
    expect(semanasDoCiclo({ '1': 'a', '2026-12-21_1': 'b' }, '2026-09-28', '2026-09-28', '2026-12-27')).toEqual({ '1': 'a', '13': 'b' });
  });
  it('mostra a semana de segunda a domingo', () => {
    expect(semanaDoDia('2026-12-26')).toEqual(['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27']);
    expect(semanaDoDia('2026-12-27')[0]).toBe('2026-12-21');
  });
});

describe('dia mínimo', () => {
  const log = (...feitos: string[]) => ({ feitos, iniciados: [], adiados: [] });
  const config = { ciclo_inicio: '2026-12-28', metas: {}, big3: {}, revisoes: {} } as any;
  it('usa as essenciais do dia e completa com a próxima da agenda', () => {
    expect(essenciaisDoDia('2026-12-28', {})).toEqual(['ritual_manha', 'academia', 'trabalho_manha']);
    expect(essenciaisDoDia('2026-12-29', {})).toEqual(['ritual_manha', 'leitura_aprofundada', 'trabalho_manha']);
    expect(essenciaisDoDia('2026-12-27', {})).toHaveLength(3);
    expect(essenciaisDoDia('2026-12-28', { essenciais: ['vendas'] })).toContain('vendas');
  });
  it('cumpre o dia com as 3 essenciais, em qualquer ordem', () => {
    expect(diaCumprido('2026-12-28', config, { '2026-12-28': log('trabalho_manha', 'ritual_manha') })).toBe(false);
    const logs = { '2026-12-28': log('trabalho_manha', 'academia', 'ritual_manha') };
    expect(diaCumprido('2026-12-28', config, logs)).toBe(true);
    expect(sequencia(config, logs, '2026-12-29').dias).toBe(1);
  });
});

describe('gráficos de evolução', () => {
  const config = { ciclo_inicio: '2026-12-28', metas: {}, big3: {}, revisoes: {} } as any;
  const logs = { '2026-12-27': { feitos: ['ritual_manha', 'leitura_aprofundada'], iniciados: [], adiados: [] } };
  it('mostra o check de hoje mesmo antes de o ciclo começar', () => {
    const dias = evolucao('dias', config, logs, '2026-12-27', 'espiritual');
    expect(dias).toHaveLength(14);
    expect(dias[13]).toMatchObject({ titulo: 'Hoje', pct: 100, feito: 1, planejado: 1, atual: true });
    expect(dias[12]).toMatchObject({ pct: 0, planejado: 1 });
    expect(evolucao('semanas', config, logs, '2026-12-27').every((s) => s.pct === null && !s.atual)).toBe(true);
  });
  it('soma a janela de 7 dias por área', () => {
    expect(evolucao('dias', config, logs, '2026-12-27', 'espiritual', 7)[13]).toMatchObject({ feito: 1, planejado: 7, pct: 14 });
  });
});

describe('etapas', () => {
  const bloco = (id: string) => ROTINA.find((b) => b.id === id)!;
  it('divide o ritual da manhã em 10 etapas que somam o bloco', () => {
    const e = etapasDaNota('ritual_manha', bloco('ritual_manha').nota);
    expect(e).toHaveLength(10);
    expect(e.reduce((s, x) => s + x.minutos!, 0)).toBe(95);
    expect(new Set(e.map((x) => x.id)).size).toBe(10);
  });
  it('lê etapas por horário e ignora notas comuns', () => {
    expect(etapasDaNota('academia', bloco('academia').nota, '10:20').map((x) => x.minutos)).toEqual([10, 50, 10, 15]);
    expect(etapasDaNota('trote', bloco('trote').nota)).toEqual([]);
    expect(etapasDaNota('x', 'Ler 10m; anotar o que aprendi')).toEqual([]);
  });
  it('fecha a missão na última etapa e reabre ao desmarcar', () => {
    const ids = ['m:a', 'm:b'];
    expect(mudancaDaEtapa([], 'm', ids, 'm:a')).toEqual({ marcar: ['m:a'], desmarcar: [] });
    expect(mudancaDaEtapa(['m:a'], 'm', ids, 'm:b')).toEqual({ marcar: ['m:b', 'm'], desmarcar: [] });
    expect(mudancaDaEtapa(['m'], 'm', ids, 'm:a')).toEqual({ marcar: ['m:b'], desmarcar: ['m:a', 'm'] });
    expect(mudancaDaEtapa(['m:a'], 'm', ids, 'm:a')).toEqual({ marcar: [], desmarcar: ['m:a'] });
  });
});

it('aceita só links reais do Spotify', () => {
  const ok = 'https://open.spotify.com/embed/playlist/37i9dQZF1DX0XUsuxWHRQd';
  expect(embedSpotify('https://open.spotify.com/intl-pt/playlist/37i9dQZF1DX0XUsuxWHRQd?si=abc')).toBe(ok);
  expect(embedSpotify('spotify:playlist:37i9dQZF1DX0XUsuxWHRQd')).toBe(ok);
  for (const ruim of ['', 'texto', 'javascript:alert(1)', 'https://open.spotify.com.golpe.com/playlist/37i9dQZF1DX0XUsuxWHRQd', 'https://open.spotify.com/user/37i9dQZF1DX0XUsuxWHRQd']) expect(embedSpotify(ruim)).toBeNull();
  expect(linkSeguro('javascript:alert(1)')).toBeNull();
});

it('salva a música da etapa e recusa link inválido', () => {
  const salvarConfig = vi.fn().mockResolvedValue(undefined);
  render(<Musica chave="ritual_manha:terco" rotulo="Terço" r={{ config: { musicas: {} }, salvarConfig } as any} />);
  fireEvent.click(screen.getByRole('button', { name: 'Adicionar música de Terço' }));
  const campo = screen.getByLabelText('Link do Spotify');
  fireEvent.change(campo, { target: { value: 'https://youtube.com/x' } });
  fireEvent.click(screen.getByText('Salvar música'));
  expect(screen.getByRole('alert')).toBeTruthy();
  expect(salvarConfig).not.toHaveBeenCalled();
  fireEvent.change(campo, { target: { value: 'https://open.spotify.com/playlist/37i9dQZF1DX0XUsuxWHRQd' } });
  fireEvent.click(screen.getByText('Salvar música'));
  expect(salvarConfig).toHaveBeenCalledWith({ musicas: { 'ritual_manha:terco': 'https://open.spotify.com/playlist/37i9dQZF1DX0XUsuxWHRQd' } });
});

it('separa tarefas atrasadas e traz para hoje sem perder campos', () => {
  const t = { id: 't', area_id: 'familia', type: 'tarefa', data: { titulo: 'X', prazo: '2026-07-24', status: 'A Fazer', prioridade: 'Média' } };
  expect(atrasada(t, '2026-12-26')).toBe(true);
  expect(atrasada({ ...t, data: { ...t.data, status: 'Concluído', completedDate: '2026-12-26' } }, '2026-12-26')).toBe(false);
  expect(paraHoje(t, '2026-12-26').data).toEqual({ ...t.data, prazo: '2026-12-26' });
});

it('abre a área certa a partir da agenda', () => {
  const area = (id: string) => areaDoBloco(ROTINA.find((b) => b.id === id)!);
  expect(area('ritual_manha')).toBe('espiritual');
  expect(area('leitura_aprofundada')).toBe('leitura');
  expect(area('almoco')).toBe('alimentacao');
  expect(area('sono')).toBe('esporte');
});

it('mostra no Hoje o Spotify mais recente da biblioteca', () => {
  const l = (id: string, url: string, created_at: string, archived = false) => ({ id, area_id: 'geral', type: 'gv_link', created_at, data: { url, archived } });
  const a = 'https://open.spotify.com/playlist/37i9dQZF1DX0XUsuxWHRQd', b = 'https://open.spotify.com/album/37i9dQZF1DX0XUsuxWHRQe';
  expect(ultimoSpotify([l('1', a, '2026-01-01'), l('2', b, '2026-02-01'), l('3', 'https://drive.google.com/x', '2026-03-01')])).toBe(b);
  expect(ultimoSpotify([l('1', a, '2026-01-01'), l('2', b, '2026-02-01', true)])).toBe(a);
  expect(ultimoSpotify([])).toBe('');
});
