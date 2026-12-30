import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server.node';
import { isStandalone } from '@/lib/pwa-config';
import AppShell from '@/components/pwa/AppShell';

jest.mock('@/lib/pwa-config', () => ({ isStandalone: jest.fn() }));
jest.mock('@/components/ui/LaunchScreen', () => () => <div>Launch Screen</div>);
jest.mock('@/components/ui/Loading', () => () => <div>Loading...</div>);

describe('AppShell', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.mocked(isStandalone).mockReset().mockReturnValue(false);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('shows a hydration fallback without inspecting the browser on the server', () => {
    const html = renderToString(<AppShell>App Content</AppShell>);
    expect(html).toContain('Loading...');
    expect(html).not.toContain('App Content');
    expect(isStandalone).not.toHaveBeenCalled();
  });

  it('hydrates the server output and displays the children', () => {
    const shell = <AppShell>App Content</AppShell>;
    const container = document.createElement('div');
    container.innerHTML = renderToString(shell);
    document.body.appendChild(container);
    const onRecoverableError = jest.fn();
    render(shell, { container, hydrate: true, onRecoverableError });
    expect(screen.getByText('App Content')).toBeInTheDocument();
    expect(onRecoverableError).not.toHaveBeenCalled();
  });

  it('shows the launch screen only while a standalone app starts', () => {
    jest.mocked(isStandalone).mockReturnValue(true);
    render(<AppShell>App Content</AppShell>);
    expect(screen.getByText('Launch Screen')).toBeInTheDocument();
    expect(screen.queryByText('App Content')).toBeNull();
    act(() => jest.advanceTimersByTime(1500));
    expect(screen.queryByText('Launch Screen')).toBeNull();
    expect(screen.getByText('App Content')).toBeInTheDocument();
  });

  it('applies standalone mode classes', () => {
    jest.mocked(isStandalone).mockReturnValue(true);
    render(<AppShell launchScreenDuration={0}>App Content</AppShell>);
    expect(screen.getByRole('main').parentElement).toHaveClass('standalone-mode');
  });

  it('shows browser content immediately without a launch timer', () => {
    render(<AppShell>App Content</AppShell>);
    expect(screen.getByRole('main').parentElement).toHaveClass('browser-mode');
    expect(jest.getTimerCount()).toBe(0);
  });

  it('honors custom launch duration', () => {
    jest.mocked(isStandalone).mockReturnValue(true);
    render(<AppShell launchScreenDuration={3000}>App Content</AppShell>);
    act(() => jest.advanceTimersByTime(2999));
    expect(screen.getByText('Launch Screen')).toBeInTheDocument();
    act(() => jest.advanceTimersByTime(1));
    expect(screen.getByText('App Content')).toBeInTheDocument();
  });

  it('disables the launch screen when showLaunchScreen is false', () => {
    jest.mocked(isStandalone).mockReturnValue(true);
    render(<AppShell showLaunchScreen={false}>App Content</AppShell>);
    expect(screen.getByText('App Content')).toBeInTheDocument();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('cancels a running timer when disabled', () => {
    jest.mocked(isStandalone).mockReturnValue(true);
    const { rerender } = render(<AppShell>App Content</AppShell>);
    expect(jest.getTimerCount()).toBe(1);
    rerender(<AppShell showLaunchScreen={false}>App Content</AppShell>);
    expect(screen.getByText('App Content')).toBeInTheDocument();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('keeps custom classes on the shell', () => {
    render(<AppShell className="custom-class">App Content</AppShell>);
    expect(screen.getByRole('main').parentElement).toHaveClass('app-shell', 'custom-class');
  });
});
