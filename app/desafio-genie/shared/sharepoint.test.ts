import { describe, expect, it } from 'vitest';
import { itensSharepoint, localDe } from './sharepoint';

describe('sharepoint', () => {
  it('reads search hits and folder listings, skipping list forms', () => {
    const busca = JSON.stringify({ value: [{ hitsContainers: [{ hits: [
      { resource: { name: 'TCO.xlsx', id: 'i1', webUrl: 'https://x.sharepoint.com/sites/Financeiro/Shared Documents/2027/TCO.xlsx', lastModifiedDateTime: '2026-11-01T00:00:00Z', file: {}, size: 2048, parentReference: { driveId: 'd1' } } },
      { resource: { name: 'Manufacturing', id: 'f9', webUrl: 'https://x-my.sharepoint.com/personal/a_b/Documents/Forum/Manufacturing', parentReference: { driveId: 'd1' } } },
      { resource: { name: 'reuniao.mp4', id: 'v1', file: {}, webUrl: 'https://x-my.sharepoint.com/personal/a_b/Documents/reuniao.mp4' } },
      { resource: { name: 'video.mp4', id: 'i2', webUrl: 'https://x-my.sharepoint.com/personal/a_b/Documents/Forms/DispForm.aspx?ID=1' } },
    ] }] }] });
    const it = itensSharepoint(busca);
    expect(it[0]).toEqual({ nome: 'TCO.xlsx', pasta: false, url: 'https://x.sharepoint.com/sites/Financeiro/Shared Documents/2027/TCO.xlsx', local: 'Financeiro · 2027', alterado: '2026-11-01T00:00:00Z', driveId: 'd1', itemId: 'i1', tamanho: 2048 });
    expect(it.map((x) => [x.nome, x.pasta])).toEqual([['TCO.xlsx', false], ['Manufacturing', true]]);
    const pasta = JSON.stringify({ value: [{ name: 'Apps', id: 'f1', folder: { childCount: 2 }, webUrl: 'https://x-my.sharepoint.com/personal/a_b/Documents/Apps', parentReference: { driveId: 'd2' } }] });
    expect(itensSharepoint(pasta)[0]).toMatchObject({ nome: 'Apps', pasta: true, local: 'OneDrive', driveId: 'd2' });
    expect(itensSharepoint('not json')).toEqual([]);
  });
  it('names where the file lives', () => {
    expect(localDe('https://x-my.sharepoint.com/personal/a_b/Documents/Pasta%20A/f.xlsx')).toBe('OneDrive · Pasta A');
  });
});
