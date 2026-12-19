import { Component, input } from '@angular/core';

/** Themed loading indicator: rotating circle with a message to its right. */
@Component({
  selector: 'app-loading',
  templateUrl: './loading.component.html',
  styleUrl: './loading.component.css',
  host: {
    role: 'status',
    'aria-live': 'polite',
  },
})
export class LoadingComponent {
  readonly message = input('Loading…');
}
