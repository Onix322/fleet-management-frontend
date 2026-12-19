import { Component, input, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

/**
 * One icon button for a navigation pill.
 *
 * Reused by the sidebar, the phone submenu, the topbar user pill and any other
 * action pill. It renders a router link when `link` is set, otherwise a plain
 * button that emits `pressed`. The active state is either the current route
 * (`is-active`, managed by RouterLinkActive) or the `active` input for
 * non-link buttons such as a submenu parent.
 *
 * Sizing is delegated to two custom properties so every pill can tune the hit
 * area and the icon without forking the component:
 *   --nav-button-size       (defaults to --size-icon-button)
 *   --nav-button-icon-size  (defaults to --size-icon)
 */
@Component({
  selector: 'app-nav-button',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './nav-button.component.html',
  styleUrl: './nav-button.component.css',
})
export class NavButtonComponent {
  readonly icon = input.required<string>();
  readonly label = input.required<string>();
  /** Router link; when omitted the component renders a button. */
  readonly link = input<string | null>(null);
  /** Exact match for RouterLinkActive; false keeps parent routes active. */
  readonly exact = input(true);
  /** Manual active state, used by buttons that only toggle a group. */
  readonly active = input(false);
  readonly disabled = input(false);
  readonly pressed = output<void>();
}
