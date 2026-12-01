import { Component } from '@angular/core';
import { NavButtonComponent, NavPillComponent } from '../../../plugin-sdk';

@Component({
  selector: 'app-topbar',
  imports: [NavButtonComponent, NavPillComponent],
  templateUrl: './topbar.component.html',
  styleUrl: './topbar.component.css',
})
export class TopbarComponent {}
