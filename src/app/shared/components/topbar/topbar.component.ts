import { Component } from '@angular/core';
import { NavPillComponent } from '../nav-pill/nav-pill.component';

@Component({
  selector: 'app-topbar',
  imports: [NavPillComponent],
  templateUrl: './topbar.component.html',
  styleUrl: './topbar.component.css',
})
export class TopbarComponent {}
