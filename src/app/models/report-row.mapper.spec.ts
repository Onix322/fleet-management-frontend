import type { ReportInspection } from './models';
import { reportPeriod, toReportExpandableRow } from './report-row.mapper';

const REPORT: ReportInspection = {
  id: 'r1',
  title: 'Weekly inspection',
  description: 'Routine inspection of the van.',
  createdAt: [2026, 10, 20, 9, 0, 0, 0],
  updatedAt: [2026, 10, 27, 9, 0, 0, 0],
  status: 'InProgress',
  type: 'Weekly',
  images: [
    {
      id: 'i1',
      path: 'a.png',
      width: 100,
      height: 100,
      aspectRatioHeight: null,
      aspectRatioWidth: null,
    },
  ],
  vehicle: {
    id: 'v1',
    operationalStatus: 'ACTIVE',
    brand: 'Mercedes-Benz',
    model: 'Sprinter',
    constructionYear: 1614556800000,
    ownType: 'OWNED',
    registrationDate: 1614556800000,
    totalMileage: 120000,
    images: [],
    reportInspections: [],
    reportDamages: [],
  },
};

describe('toReportExpandableRow', () => {
  it('projects the contract into generic row cells', () => {
    const row = toReportExpandableRow(REPORT);

    expect(row.cells).toHaveLength(4);
    expect(row.cells[0]).toEqual({
      primary: 'Mercedes-Benz Sprinter',
      secondary: 'Weekly',
    });
    expect(row.cells[1]).toEqual({
      primary: 'Weekly inspection',
      secondary: 'Routine inspection of the van.',
    });
    expect(row.cells[2]).toEqual({ primary: '20 Oct 2026 – 27 Oct 2026' });
    expect(row.cells[3]).toEqual({
      primary: 'In Progress',
      align: 'end',
      chevron: true,
    });
  });

  it('can lead with the report period instead of the vehicle', () => {
    const row = toReportExpandableRow(REPORT, 'period');

    expect(row.cells[0]).toEqual({ primary: '20 Oct 2026 – 27 Oct 2026' });
  });

  it('describes the expanded panel', () => {
    const row = toReportExpandableRow(REPORT);

    expect(row.title).toBe('Mercedes-Benz Sprinter');
    expect(row.subtitle).toBe('Weekly inspection');
    expect(row.meta).toBe('Weekly');
    expect(row.metaDetail).toBe('(In Progress)');
    expect(row.note).toBe('Routine inspection of the van.');
    expect(row.statusLabel).toBe('In Progress');
  });

  it('derives the period from the report timestamps', () => {
    expect(reportPeriod(REPORT)).toBe('20 Oct 2026 – 27 Oct 2026');
  });

  it('falls back to the placeholder image when the report has none', () => {
    expect(toReportExpandableRow({ ...REPORT, images: [] }).images).toEqual([
      'assets/img/full-image.png',
    ]);
  });

  it('prefers the report images and skips empty paths', () => {
    const row = toReportExpandableRow({
      ...REPORT,
      images: [
        {
          id: 'a',
          path: 'a.png',
          width: null,
          height: null,
          aspectRatioHeight: null,
          aspectRatioWidth: null,
        },
        {
          id: 'b',
          path: null,
          width: null,
          height: null,
          aspectRatioHeight: null,
          aspectRatioWidth: null,
        },
        {
          id: 'c',
          path: 'b.png',
          width: null,
          height: null,
          aspectRatioHeight: null,
          aspectRatioWidth: null,
        },
      ],
    });

    expect(row.images).toEqual(['a.png', 'b.png']);
  });
});
