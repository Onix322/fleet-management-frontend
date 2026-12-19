import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { VehicleEditPage } from './vehicle-edit-page';

describe('VehicleEditPage', () => {
  let component: VehicleEditPage;
  let fixture: ComponentFixture<VehicleEditPage>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [VehicleEditPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(VehicleEditPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
