import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('canvas-confetti', () => ({
  default: vi.fn(),
}));

import { FinanceProvider } from '../../context/FinanceContext';
import { SettingsScreen } from '../SettingsScreen';

describe('SettingsScreen Appearance & Visual Identity Studio', () => {
  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.themePreset;
    delete document.documentElement.dataset.motion;
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('renders live preview, 5 curated presets, couple color inversion, motion selector, and Sobre o Junto footer', () => {
    render(
      <FinanceProvider>
        <SettingsScreen />
      </FinanceProvider>
    );

    expect(screen.getByText('Aparência & Identidade Visual')).toBeTruthy();
    expect(screen.getByTestId('theme-live-preview')).toBeTruthy();

    // Switch to Neo-Gótico Stealth preset
    const stealthBtn = screen.getByRole('button', { name: /Neo-Gótico Stealth/i });
    fireEvent.click(stealthBtn);

    expect(document.documentElement.dataset.themePreset).toBe('neo-gothic-stealth');
    expect(document.documentElement.style.getPropertyValue('--accent-primary')).toBe('#F4F5F7');
    expect(document.documentElement.style.getPropertyValue('--partner-a-color')).toBe('#F4F5F7');
    expect(document.documentElement.style.getPropertyValue('--partner-b-color')).toBe('#56F09A');

    // Swap partner colors
    const swapBtn = screen.getByRole('button', { name: /Inverter Cores do Casal/i });
    fireEvent.click(swapBtn);

    expect(document.documentElement.style.getPropertyValue('--partner-a-color')).toBe('#56F09A');
    expect(document.documentElement.style.getPropertyValue('--partner-b-color')).toBe('#F4F5F7');

    // Pick a curated swatch for Partner 1
    const cyanSwatches = screen.getAllByRole('button', {
      name: /Cor de .*Ciano Clínico/i,
    });
    fireEvent.click(cyanSwatches[0]);
    expect(document.documentElement.style.getPropertyValue('--partner-a-color')).toBe('#38BDF8');

    // Switch motion preference to static
    const staticMotion = screen.getByRole('radio', { name: /Estático/i });
    fireEvent.click(staticMotion);
    expect(document.documentElement.dataset.motion).toBe('static');

    // Verify footer
    const footer = screen.getByRole('contentinfo', { name: /Sobre o Junto/i });
    expect(footer.textContent).toContain('Sobre o Junto');
    expect(footer.textContent).toContain('Versão 2.3');
  });
});
