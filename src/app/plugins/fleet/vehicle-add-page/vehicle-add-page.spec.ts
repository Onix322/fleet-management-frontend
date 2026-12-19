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
    resumeFixture.componentRef.setInput('draftId', 'draft-2');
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
});
