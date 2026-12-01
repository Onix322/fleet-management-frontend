import type { DamageReport } from './damage.models';
import { damageDate, damageSideLabel, toDamageExpandableRow } from './damage-row.mapper';

const DAMAGE: DamageReport = {
  id: 'd1',
  vehicleId: 'v1',
  licensePlate: 'M AZ 2833',
  vin: 'WI123JSIDPWE23334',
  occurredAt: null,
  reportedAt: new Date(2026, 10, 14).getTime(),
  reportedBy: 'A. Pop',
  mileage: 124300,
  side: 'RIGHT',
  description: 'Scratch on the rear right door, paint chipped.',
  status: 'NEW',
  imageUrls: ['a.png', '', 'b.png'],
};

describe('toDamageExpandableRow', () => {
  it('projects the damage into generic row cells', () => {
    const row = toDamageExpandableRow(DAMAGE);

    expect(row.cells).toHaveLength(4);
    expect(row.cells[0]).toEqual({
      primary: 'Right damage',
      secondary: 'Scratch on the rear right door, paint chipped.',
    });
    expect(row.cells[1]).toEqual({ primary: '14 Nov 2026', secondary: 'Reported' });
    expect(row.cells[2]).toEqual({ primary: '124,300 km' });
    expect(row.cells[3]).toEqual({ primary: 'New', align: 'end', chevron: true });
  });

  it('describes the expanded panel', () => {
    const row = toDamageExpandableRow(DAMAGE);

    expect(row.title).toBe('Right damage');
    expect(row.subtitle).toBe('124,300 km');
    expect(row.meta).toBe('14 Nov 2026');
    expect(row.metaDetail).toBe('(reported by A. Pop)');
    expect(row.note).toBe(DAMAGE.description);
    expect(row.statusLabel).toBe('New');
  });

  it('drops empty media entries and keeps all photos', () => {
    const row = toDamageExpandableRow(DAMAGE);

    expect(row.images).toEqual(['a.png', 'b.png']);
    expect(row.thumbnail).toBe('a.png');
    expect(row.thumbnailAlt).toBe('Right damage photo');
  });

  it('falls back to the placeholder when the damage has no photos', () => {
    const row = toDamageExpandableRow({ ...DAMAGE, imageUrls: [] });

    expect(row.images).toEqual(['assets/img/full-image.png']);
    expect(row.thumbnail).toBe('assets/img/full-image.png');
  });

  it('can lead with the vehicle for a fleet-wide damage list', () => {
    const row = toDamageExpandableRow(DAMAGE, 'vehicle');

    expect(row.cells[0]).toEqual({ primary: 'M AZ 2833', secondary: 'WI123JSIDPWE23334' });
    expect(row.cells[1]).toEqual({
      primary: 'Right damage',
      secondary: 'Scratch on the rear right door, paint chipped.',
    });
    expect(row.title).toBe('M AZ 2833');
    expect(row.subtitle).toBe('Right · 124,300 km');
  });

  it('formats side, status and mileage', () => {
    expect(damageSideLabel('REAR_LEFT')).toBe('Rear left');
    expect(damageDate(new Date(2026, 0, 5).getTime())).toBe('05 Jan 2026');
    expect(toDamageExpandableRow({ ...DAMAGE, status: 'CHARGED' }).statusLabel).toBe('Charged');
  });
});
