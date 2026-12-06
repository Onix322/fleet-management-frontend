import { Component, input } from '@angular/core';

export type PillOrientation = 'horizontal' | 'vertical';

@Component({
  selector: 'app-pill',
  templateUrl: './pill.component.html',
  styleUrl: './pill.component.css',
  host: {
    '[class.vertical]': 'orientation() === "vertical"',
    '[class.horizontal]': 'orientation() === "horizontal"',
  },
})
export class PillComponent {
  readonly orientation = input<PillOrientation>('horizontal');
}
