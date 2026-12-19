import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ConfirmDialogComponent } from './confirm-dialog.component';

@Component({
  imports: [ConfirmDialogComponent],
  template: `
    <app-confirm-dialog
      [open]="open()"
      [item]="item()"
      [message]="message()"
      (confirmed)="confirmed = true"
      (cancelled)="cancelled = true"
    />
  `,
})
class HostComponent {
  readonly open = signal(true);
  readonly item = signal<string | null>('B-101-FLT');
  readonly message = signal<string | null>(null);
  confirmed = false;
  cancelled = false;
}

describe('ConfirmDialogComponent', () => {
  let fixture: ComponentFixture<HostComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
  });

  it('shows the confirmation message with and without an item', () => {
    const host = fixture.componentInstance;
    expect(fixture.nativeElement.textContent).toContain(
      'Are you sure you want to delete: B-101-FLT?',
    );

    host.item.set(null);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Are you sure you want to delete?');

    host.message.set('Are you sure you want to continue?');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Are you sure you want to continue?');
  });

  it('emits confirmed and cancelled', () => {
    const host = fixture.componentInstance;
    const confirm = (fixture.nativeElement as HTMLElement).querySelector(
      'button[aria-label="Delete"]',
    ) as HTMLButtonElement;
    confirm.click();
    expect(host.confirmed).toBe(true);

    host.open.set(true);
    fixture.detectChanges();
    const cancel = (fixture.nativeElement as HTMLElement).querySelector(
      'button[aria-label="Cancel"]',
    ) as HTMLButtonElement;
    cancel.click();
    expect(host.cancelled).toBe(true);
  });
});
