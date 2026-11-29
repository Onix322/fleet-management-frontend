import type { Report } from './fleet.models';
import { toReportExpandableRow } from './report-row.mapper';

const REPORT: Report = {
  id: 'r1',
  vehicleId: 'v1',
  licensePlate: 'M AZ 2833',
  vin: 'WI123JSIDPWE23334',
  damageCount: 3,
  period: '20.10.2026 - 27.10.2027',
  status: 'InProgress',
  frequency: 'Weekly',
  startDate: '2026-10-20',
  endDate: '2027-10-27',
};

describe('toReportExpandableRow', () => {
  it('projects the contract into generic row cells', () => {
    const row = toReportExpandableRow(REPORT);

    expect(row.cells).toHaveLength(4);
    expect(row.cells[0]).toEqual({ primary: 'M AZ 2833', secondary: 'WI123JSIDPWE23334' });
    expect(row.cells[1]).toEqual({ primary: '3 Damages' });
    expect(row.cells[2]).toEqual({ primary: 'Weekly' });
    expect(row.cells[3]).toEqual({ primary: 'In Progress', align: 'end', chevron: true });
  });

  it('can lead with the report period instead of the vehicle', () => {
    const row = toReportExpandableRow(REPORT, 'period');

    expect(row.cells[0]).toEqual({ primary: REPORT.period });
  });

  it('describes the expanded panel', () => {
    const row = toReportExpandableRow(REPORT);

    expect(row.title).toBe('M AZ 2833');
    expect(row.subtitle).toBe('WI123JSIDPWE23334');
    expect(row.meta).toBe('Weekly');
    expect(row.metaDetail).toBe('(3 Damages)');
    expect(row.note).toBe(REPORT.period);
    expect(row.statusLabel).toBe('In Progress');
  });

  it('falls back to the placeholder image when the report has none', () => {
    expect(toReportExpandableRow(REPORT).images).toEqual(['assets/img/full-image.png']);
  });

  it('prefers the media list when the report provides one', () => {
    const row = toReportExpandableRow({ ...REPORT, imageUrls: ['a.png', '', 'b.png'] });

    expect(row.images).toEqual(['a.png', 'b.png']);
  });
});
