import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { VehicleAddPage } from './vehicle-add-page';

describe('VehicleAddPage', () => {
  let component: VehicleAddPage;
  let fixture: ComponentFixture<VehicleAddPage>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [VehicleAddPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(VehicleAddPage);
    component = fixture.componentInstance;
    fixture.detectChanges();

    TestBed.inject(HttpTestingController)
      .expectOne('/api/draft/create')
      .flush({ id: 'draft-1', draftStatus: 'IN_PROGRESS' });
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('resumes an existing draft when a draft id is provided', async () => {
    const resumeFixture = TestBed.createComponent(VehicleAddPage);
    resumeFixture.componentRef.setInput('entryId', 'draft-2');
    resumeFixture.detectChanges();

    TestBed.inject(HttpTestingController)
      .expectOne('/api/draft/draft-2')
      .flush({
        id: 'draft-2',
        draftStatus: 'IN_PROGRESS',
        licensePlate: 'B-102-FLT',
        images: [],
      });
    await resumeFixture.whenStable();
    expect(resumeFixture.componentInstance).toBeTruthy();
  });

  it('loads a vehicle for edit when the entry id is not a draft', async () => {
    const editFixture = TestBed.createComponent(VehicleAddPage);
    editFixture.componentRef.setInput('entryId', 'vehicle-1');
    editFixture.detectChanges();

    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/draft/vehicle-1').flush(null, { status: 404, statusText: 'Not Found' });
    await Promise.resolve();
    await Promise.resolve();
    http.expectOne('/api/vehicle/van/vehicle-1').flush({
      id: 'vehicle-1',
      licensePlate: 'B-102-FLT',
      vin: 'VIN123',
      status: 'ACTIVE',
      brand: 'Ford',
      model: 'Transit',
      constructionYear: null,
      ownType: 'OWNED',
      registrationDate: null,
      totalMileage: null,
      lastPTI: null,
      profileImages: [],
    });
    await editFixture.whenStable();

    expect(editFixture.componentInstance.mode()).toBe('edit');
    expect(editFixture.componentInstance.pageTitle()).toBe('Edit vehicle');
  });
});
