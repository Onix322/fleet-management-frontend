import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { PluginRuntimeService } from '../plugin-sdk';
import { SidebarComponent } from '../shared/components/sidebar/sidebar.component';
import { TopbarComponent } from '../shared/components/topbar/topbar.component';

/**
 * The application chrome: topbar, plugin-driven nav pill and the workspace
 * every page renders into. Plugins never recreate this layout themselves.
 */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, TopbarComponent, SidebarComponent],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.css',
})
export class ShellComponent {
  constructor() {
    // Plugins subscribe to platform events once the shell exists.
    inject(PluginRuntimeService).start();
  }
}
