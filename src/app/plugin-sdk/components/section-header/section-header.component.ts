import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-section-header',
  imports: [RouterLink],
  templateUrl: './section-header.component.html',
  styleUrl: './section-header.component.css',
  host: {
    '[style.--link-gap]': 'linkGap()',
  },
})
export class SectionHeaderComponent {
  readonly title = input.required<string>();
  readonly linkText = input<string>();
  readonly linkHref = input<string>();
  readonly gap = input<number>();
  readonly actionButtons = input<boolean>(false)

  protected readonly linkGap = computed(() => {
    const gap = this.gap();
    return gap != null ? `calc(${gap} * var(--u))` : null;
  });

  protected readonly internalLink = computed(() => this.linkHref()?.startsWith('/') ?? false);
}
