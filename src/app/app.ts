import { Component, inject, signal } from '@angular/core';
import { ThemeService } from './plugin-sdk';
import { ShellComponent } from './shell/shell.component';

@Component({
  selector: 'app-root',
  imports: [ShellComponent],
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  protected readonly title = signal('fleet-management');

  constructor() {
    // Apply the stored color theme before the shell renders.
    inject(ThemeService);
  }
}
