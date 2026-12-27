// Links externos colados pelo usuário: músicas do Spotify e planilhas.

const TIPOS = ['playlist', 'album', 'track', 'artist', 'show', 'episode'];

/** Converte um link do Spotify no endereço do player. Devolve null se não for reconhecido. */
export function embedSpotify(link: string): string | null {
  const texto = link.trim();
  let tipo = '', id = '';
  const uri = texto.match(/^spotify:([a-z]+):([A-Za-z0-9]+)$/);
  if (uri) [, tipo, id] = uri;
  else {
    let url: URL;
    try { url = new URL(texto); } catch { return null; }
    if (url.protocol !== 'https:' || url.hostname !== 'open.spotify.com') return null;
    const partes = url.pathname.split('/').filter((p) => p && p !== 'embed' && !/^intl-/.test(p));
    [tipo = '', id = ''] = partes;
  }
  if (!TIPOS.includes(tipo) || !/^[A-Za-z0-9]{10,40}$/.test(id)) return null;
  return `https://open.spotify.com/embed/${tipo}/${id}`;
}

export interface Planilha {
  id: string;
  titulo: string;
  url: string;
  /** Início do ciclo a que pertence, ou 'todos'. */
  ciclo: string;
  /** Área onde os dados também aparecem. */
  area?: string;
  /** Aba lida do Google Sheets; vazio = primeira. */
  aba?: string;
}

/** Id de uma planilha do Google Sheets, ou null para outros links. */
export function idDaPlanilha(link: string): string | null {
  try {
    const url = new URL(link.trim());
    if (url.protocol !== 'https:' || url.hostname !== 'docs.google.com') return null;
    return url.pathname.match(/^\/spreadsheets\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]{20,})(?:\/|$)/)?.[1] || null;
  } catch { return null; }
}

export function linkSeguro(link: string): string | null {
  try {
    const url = new URL(link.trim());
    return url.protocol === 'https:' ? url.href : null;
  } catch { return null; }
}
