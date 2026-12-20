import type { DamageItem } from '../plugin-sdk';
import { damageDate, toDamageExpandableRow } from './damage-row.mapper';

const DAMAGE: DamageItem = {
  id: 'd1',
  vehicleId: 'v1',
  vehicleLabel: 'B-123-FLEET · WVWZZZ1JZXW000001',
  title: 'Scratch on the rear right door',
  description: 'Paint chipped.',
  type: 'Damage',
  status: 'NEW',
  reportedAt: new Date(2026, 10, 14).getTime(),
  updatedAt: null,
  photos: ['a.png', '', 'b.png'],
};

describe('toDamageExpandableRow', () => {
  it('projects the damage into generic row cells', () => {
    const row = toDamageExpandableRow(DAMAGE);

    expect(row.cells).toHaveLength(4);
    expect(row.cells[0]).toEqual({
      primary: 'B-123-FLEET',
      secondary: 'WVWZZZ1JZXW000001',
    });
    expect(row.cells[1]).toEqual({ primary: '14 Nov 2026' });
    expect(row.cells[2]).toEqual({
      primary: 'Scratch on the rear right door',
      secondary: 'Paint chipped.',
    });
    expect(row.cells[3]).toEqual({ primary: 'New', align: 'end', chevron: true });
  });

  it('describes the expanded panel', () => {
    const row = toDamageExpandableRow(DAMAGE);

    expect(row.title).toBe('Scratch on the rear right door');
    expect(row.subtitle).toBe('B-123-FLEET · WVWZZZ1JZXW000001');
    expect(row.meta).toBe('14 Nov 2026');
    expect(row.metaDetail).toBe('(Damage)');
    expect(row.note).toBe('Paint chipped.');
    expect(row.statusLabel).toBe('New');
  });

  it('drops empty media entries and keeps all photos', () => {
    const row = toDamageExpandableRow(DAMAGE);

    expect(row.images).toEqual(['a.png', 'b.png']);
    expect(row.thumbnail).toBe('a.png');
    expect(row.thumbnailAlt).toBe('Scratch on the rear right door photo');
  });

  it('falls back to the placeholder when the damage has no photos', () => {
    const row = toDamageExpandableRow({ ...DAMAGE, photos: [] });

    expect(row.images).toEqual(['assets/img/full-image.png']);
    expect(row.thumbnail).toBe('assets/img/full-image.png');
  });

  it('can lead with the vehicle for a fleet-wide damage list', () => {
    const row = toDamageExpandableRow(DAMAGE, 'vehicle');

    expect(row.cells[0]).toEqual({
      primary: 'B-123-FLEET',
      secondary: 'WVWZZZ1JZXW000001',
    });
    expect(row.cells[2]).toEqual({
      primary: 'Scratch on the rear right door',
      secondary: 'Paint chipped.',
    });
    expect(row.title).toBe('B-123-FLEET · WVWZZZ1JZXW000001');
    expect(row.subtitle).toBe(
      'Scratch on the rear right door · B-123-FLEET · WVWZZZ1JZXW000001',
    );
  });

  it('formats missing dates and unknown statuses', () => {
    expect(damageDate(null)).toBe('—');
    expect(toDamageExpandableRow({ ...DAMAGE, status: 'CHARGED' }).statusLabel).toBe('Charged');
    expect(toDamageExpandableRow({ ...DAMAGE, status: 'UNKNOWN' }).statusLabel).toBe('UNKNOWN');
  });
});
