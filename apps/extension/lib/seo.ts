/**
 * Nota de SEO (0 a 100), o checklist do SPEC.md.
 * O SPEC não define os pontos de cada item nem como achar a palavra principal:
 * as duas regras abaixo são escolhas do Radar e aparecem no card.
 */

export interface ItemSeo {
  id: 'palavra-titulo' | 'tamanho-titulo' | 'palavra-descricao' | 'descricao' | 'capitulos' | 'tags';
  /** O que fazer, mostrado quando o item falha. */
  falta: string;
  pontos: number;
  ok: boolean;
}

export interface NotaSeo {
  nota: number;
  palavraPrincipal: string | null;
  itens: ItemSeo[];
}

const VAZIAS = new Set(
  'a o e as os um uma de do da dos das no na nos nas em para pra por com sem que como mais meu minha seu sua você voce isso esse essa este esta the and for with how what your you this that from'.split(
    ' ',
  ),
);

export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function significativas(texto: string): string[] {
  return normalizar(texto)
    .split(' ')
    .filter((p) => p.length > 2 && !VAZIAS.has(p));
}

/** Verdadeiro quando todas as palavras relevantes do termo aparecem inteiras no trecho. */
export function contem(trecho: string, termo: string): boolean {
  const palavras = new Set(normalizar(trecho).split(' '));
  const procuradas = significativas(termo);
  const alvo = procuradas.length ? procuradas : normalizar(termo).split(' ').filter(Boolean);
  return alvo.length > 0 && alvo.every((p) => palavras.has(p));
}

/** Distância de edição, para reconhecer grafias erradas do nome do canal usadas como tag. */
function distancia(a: string, b: string): number {
  let anterior = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const atual = [i];
    for (let j = 1; j <= b.length; j++) {
      const troca = anterior[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1);
      atual.push(Math.min(anterior[j]! + 1, atual[j - 1]! + 1, troca));
    }
    anterior = atual;
  }
  return anterior[b.length]!;
}

/** A tag é o nome inteiro do canal, junto ou separado, com até 1 erro por palavra. */
function ehNomeDoCanal(tag: string, canal: string): boolean {
  const daTag = normalizar(tag).split(' ');
  const doCanal = normalizar(canal).split(' ');
  if (daTag.join('') === doCanal.join('')) return true;
  return (
    daTag.length === doCanal.length &&
    daTag.every((palavra, i) => {
      const certa = doCanal[i]!;
      return palavra === certa || (certa.length > 3 && distancia(palavra, certa) <= 1);
    })
  );
}

/**
 * Palavra principal: a primeira tag que não seja o nome do canal. Sem tag útil, a palavra
 * do título que mais se repete na descrição (empate fica com a que vem antes no título).
 */
export function palavraPrincipal(
  titulo: string,
  descricao: string,
  tags: readonly string[],
  canal = '',
): string | null {
  const primeiraTag = tags.find((tag) => normalizar(tag) && !ehNomeDoCanal(tag, canal));
  if (primeiraTag) return primeiraTag.trim();
  const naDescricao = normalizar(descricao).split(' ');
  let melhor: string | null = null;
  let vezes = -1;
  for (const palavra of significativas(titulo)) {
    const total = naDescricao.filter((p) => p === palavra).length;
    if (total > vezes) [melhor, vezes] = [palavra, total];
  }
  return melhor;
}

/** Regra do YouTube: ao menos 3 marcas em ordem crescente, a primeira em 0:00. */
export function temCapitulos(descricao: string): boolean {
  const marcas: number[] = [];
  for (const linha of descricao.split('\n')) {
    const achado = /^\W{0,3}(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\b/.exec(linha.trim());
    if (!achado) continue;
    const [, h, m, s] = achado;
    marcas.push(Number(h ?? 0) * 3600 + Number(m) * 60 + Number(s));
  }
  return marcas.length >= 3 && marcas[0] === 0 && marcas.every((t, i) => i === 0 || t > marcas[i - 1]!);
}

export function notaSeo(titulo: string, descricao: string, tags: readonly string[], canal = ''): NotaSeo {
  const palavra = palavraPrincipal(titulo, descricao, tags, canal);
  const caracteres = [...titulo].length;
  const primeiraLinha = descricao.split('\n').find((linha) => linha.trim()) ?? '';
  const itens: ItemSeo[] = [
    {
      id: 'palavra-titulo',
      falta: 'Palavra principal nos 40 primeiros caracteres do título',
      pontos: 20,
      ok: palavra !== null && contem([...titulo].slice(0, 40).join(''), palavra),
    },
    {
      id: 'tamanho-titulo',
      falta: `Título entre 40 e 70 caracteres (tem ${caracteres})`,
      pontos: 15,
      ok: caracteres >= 40 && caracteres <= 70,
    },
    {
      id: 'palavra-descricao',
      falta: 'Palavra principal na primeira linha da descrição',
      pontos: 20,
      ok: palavra !== null && contem(primeiraLinha, palavra),
    },
    {
      id: 'descricao',
      falta: 'Descrição com mais de 200 caracteres',
      pontos: 15,
      ok: [...descricao.trim()].length > 200,
    },
    { id: 'capitulos', falta: 'Capítulos na descrição', pontos: 15, ok: temCapitulos(descricao) },
    {
      id: 'tags',
      falta: `De 5 a 15 tags (tem ${tags.length})`,
      pontos: 15,
      ok: tags.length >= 5 && tags.length <= 15,
    },
  ];
  return {
    nota: itens.reduce((soma, item) => soma + (item.ok ? item.pontos : 0), 0),
    palavraPrincipal: palavra,
    itens,
  };
}
