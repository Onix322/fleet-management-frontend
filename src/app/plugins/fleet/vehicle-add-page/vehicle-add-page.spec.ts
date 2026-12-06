import { ComponentFixture, TestBed } from '@angular/core/testing';
import { VehicleAddPage } from './vehicle-add-page';

describe('VehicleAddPage', () => {
  let component: VehicleAddPage;
  let fixture: ComponentFixture<VehicleAddPage>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [VehicleAddPage],
    }).compileComponents();

    fixture = TestBed.createComponent(VehicleAddPage);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
