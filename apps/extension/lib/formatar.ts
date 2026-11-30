/** Números em português do Brasil. Valor desconhecido vira "n/d". */

export const DESCONHECIDO = 'n/d';

const compacto = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });

export function numero(valor: number | null): string {
  return valor === null ? DESCONHECIDO : compacto.format(valor);
}

export function multiplicador(valor: number | null): string {
  if (valor === null) return DESCONHECIDO;
  const casas = valor >= 100 ? 0 : 1;
  return `${valor.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })}x`;
}

export function porcentagem(valor: number | null): string {
  return valor === null
    ? DESCONHECIDO
    : valor.toLocaleString('pt-BR', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

export function idade(horas: number): string {
  if (!Number.isFinite(horas) || horas < 0) return DESCONHECIDO;
  if (horas < 1) return 'menos de 1 hora';
  const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
  if (horas < 48) return plural(Math.floor(horas), 'hora', 'horas');
  const dias = Math.floor(horas / 24);
  if (dias < 60) return plural(dias, 'dia', 'dias');
  if (dias < 730) return plural(Math.floor(dias / 30), 'mês', 'meses');
  return plural(Math.floor(dias / 365), 'ano', 'anos');
}
