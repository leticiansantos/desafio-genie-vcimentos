import type { Me } from '../api';

/** Name shown for the signed-in person: the registered name, else the part of the e-mail before the @. */
export function nomeExibido(me: Me): string {
  if (me.participante?.nome) return me.participante.nome;
  const local = me.email.split('@')[0] ?? me.email;
  return local.split(/[._-]+/).filter(Boolean).map((w) => w[0]?.toUpperCase() + w.slice(1)).join(' ');
}

export function iniciais(nome: string): string {
  return nome
    .split(/\s+/)
    .filter((w) => /^[\p{L}\p{N}]/u.test(w))
    .filter((_w, i, all) => i === 0 || i === all.length - 1)
    .map((w) => w[0]?.toUpperCase())
    .join('') || '?';
}
