import { Component, input } from '@angular/core';

/**
 * Hero-style header for a plugin page. Plugins put their stats or summary
 * inside it, exactly like the main dashboard hero.
 */
@Component({
  selector: 'app-page-header',
  templateUrl: './page-header.component.html',
  styleUrl: './page-header.component.css',
})
export class PageHeaderComponent {
  readonly title = input.required<string>();
  readonly subtitle = input<string>();
}
