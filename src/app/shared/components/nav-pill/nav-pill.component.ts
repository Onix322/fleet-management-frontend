import { Component, input } from '@angular/core';

export type NavOrientation = 'horizontal' | 'vertical';

@Component({
  selector: 'app-nav-pill',
  templateUrl: './nav-pill.component.html',
  styleUrl: './nav-pill.component.css',
  host: {
    '[class.vertical]': 'orientation() === "vertical"',
    '[class.horizontal]': 'orientation() === "horizontal"',
  },
})
export class NavPillComponent {
  readonly orientation = input<NavOrientation>('horizontal');
}
