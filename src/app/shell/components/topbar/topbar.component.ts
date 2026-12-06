import { Component } from '@angular/core';
import { NavButtonComponent, PillComponent } from '../../../plugin-sdk';

@Component({
  selector: 'app-topbar',
  imports: [NavButtonComponent, PillComponent],
  templateUrl: './topbar.component.html',
  styleUrl: './topbar.component.css',
})
export class TopbarComponent {}
