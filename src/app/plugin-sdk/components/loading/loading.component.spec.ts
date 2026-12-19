import { TestBed } from '@angular/core/testing';
import { LoadingComponent } from './loading.component';

describe('LoadingComponent', () => {
  it('renders the provided message next to the spinner', () => {
    TestBed.configureTestingModule({ imports: [LoadingComponent] });
    const fixture = TestBed.createComponent(LoadingComponent);
    fixture.componentRef.setInput('message', 'Creating draft...');
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.spinner')).toBeTruthy();
    expect(element.querySelector('.message')?.textContent).toBe('Creating draft...');
  });
});
