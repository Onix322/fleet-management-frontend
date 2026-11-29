import { TestBed } from '@angular/core/testing';
import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.style.colorScheme = '';
  });

  it('defaults to light and applies the theme attribute', () => {
    const theme = TestBed.inject(ThemeService);

    expect(theme.mode()).toBe('light');
    expect(document.documentElement.dataset['theme']).toBe('light');
  });

  it('stores the choice separately for each user', () => {
    const theme = TestBed.inject(ThemeService);

    theme.useUser('alice');
    theme.setMode('dark');
    expect(localStorage.getItem('fleet-management.theme.alice')).toBe('dark');

    theme.useUser('bob');
    expect(theme.mode()).toBe('light');

    theme.useUser('alice');
    expect(theme.mode()).toBe('dark');
    expect(document.documentElement.dataset['theme']).toBe('dark');
  });
});
