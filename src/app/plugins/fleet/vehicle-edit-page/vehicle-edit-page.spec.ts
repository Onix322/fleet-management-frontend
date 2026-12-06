import { ComponentFixture, TestBed } from '@angular/core/testing';
import { VehicleEditPage } from './vehicle-edit-page';

describe('VehicleEditPage', () => {
  let component: VehicleEditPage;
  let fixture: ComponentFixture<VehicleEditPage>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [VehicleEditPage],
    }).compileComponents();

    fixture = TestBed.createComponent(VehicleEditPage);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
