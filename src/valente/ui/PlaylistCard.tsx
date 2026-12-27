import { ArrowUpRight } from 'lucide-react';
import { embedSpotify, linkSeguro } from '../links';
import { usePlayer } from '../player';
import type { useResumo } from '../useResumo';
import { useWorkspace, type Entry } from '../workspace';
import { Musica } from './PainelDia';
import { Titulo } from './kit';

/** Link do Spotify mais recente salvo em Diário e arquivos. */
export function ultimoSpotify(entries: Entry[]): string {
  return entries.filter((e) => e.type === 'gv_link' && !e.data.archived && embedSpotify(String(e.data.url || '')))
    .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))[0]?.data.url || '';
}

export function PlaylistCard({ r }: { r: Pick<ReturnType<typeof useResumo>, 'config' | 'salvarConfig'> }) {
  const { entries } = useWorkspace();
  const { atual, tocar } = usePlayer();
  const link = r.config.musicas?.hoje || ultimoSpotify(entries);
  const embed = link ? embedSpotify(link) : null;
  const fixo = Boolean(embed && atual?.embed === embed);
  return <section className="painel p-4">
    <Titulo extra={embed && linkSeguro(link) ? <a className="gv-link" href={link} target="_blank" rel="noopener noreferrer">Abrir no Spotify<ArrowUpRight size={12} className="inline ml-1" /></a> : undefined}>Minha playlist</Titulo>
    {embed && !fixo && <iframe title="Playlist do Spotify" src={embed} width="100%" height={152} loading="lazy" style={{ border: 0, borderRadius: 12, display: 'block' }} allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" />}
    <Musica chave="hoje" rotulo="Minha playlist" r={r}>
      <p className="flex-1 min-w-0 text-sm text-mute py-2">{!embed ? 'Toque na nota musical e cole o link do Spotify.' : fixo ? 'Tocando no player fixo.' : 'Para trocar de tela sem parar a música, use o player fixo.'}</p>
      {embed && !fixo && <button className="gv-link shrink-0 py-2" onClick={() => tocar({ embed, rotulo: 'Minha playlist' })}>Player fixo</button>}
    </Musica>
  </section>;
}
