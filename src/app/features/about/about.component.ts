import { Component } from '@angular/core';

@Component({
  selector: 'app-about',
  templateUrl: './about.component.html',
  styleUrl: './about.component.scss',
})
export class AboutComponent {
  protected readonly directories = [
    { path: 'src/app/core/', purpose: 'Singleton services, HTTP interceptors, and route guards' },
    { path: 'src/app/shared/', purpose: 'Reusable UI components, directives, and pipes' },
    { path: 'src/app/features/', purpose: 'Lazy-loaded feature pages and domain modules' },
    { path: 'src/environments/', purpose: 'Build-time environment configuration files' },
  ];
}
