import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import InstallPrompt from '@/components/pwa/InstallPrompt';
import { watchInstallOffer } from '@/lib/hooks/useInstallOffer';
import { offerInstall } from './install-event';

describe('InstallPrompt', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  it('shows the install benefits only after the browser makes installation available', () => {
    render(<InstallPrompt />);
    expect(screen.queryByText('Install PromptUp')).toBeNull();
    expect(offerInstall().defaultPrevented).toBe(true);
    for (const label of ['Install PromptUp', 'Get the app experience', 'Faster loading', 'Works offline', 'Push notifications']) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
  });

  it('uses an early event once and reports installation only once', async () => {
    const stop = watchInstallOffer(() => {});
    try {
      const event = offerInstall();
      const onInstall = jest.fn();
      render(<InstallPrompt onInstall={onInstall} />);
      fireEvent.click(screen.getByRole('button', { name: 'Install' }));
      await waitFor(() => expect(onInstall).toHaveBeenCalledTimes(1));
      fireEvent(window, new Event('appinstalled'));
      expect(event.prompt).toHaveBeenCalledTimes(1);
      expect(onInstall).toHaveBeenCalledTimes(1);
      expect(screen.queryByText('Install PromptUp')).toBeNull();
    } finally {
      stop();
    }
  });

  it('persists session dismissal and stays hidden on further offers', () => {
    const onDismiss = jest.fn();
    render(<InstallPrompt onDismiss={onDismiss} />);
    offerInstall();
    fireEvent.click(screen.getByLabelText('Dismiss install prompt'));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem('pwa-install-dismissed')).toBe('true');
    offerInstall();
    expect(screen.queryByText('Install PromptUp')).toBeNull();
  });

  it('honors existing dismissal', () => {
    sessionStorage.setItem('pwa-install-dismissed', 'true');
    render(<InstallPrompt />);
    offerInstall();
    expect(screen.queryByText('Install PromptUp')).toBeNull();
  });

  it('disables the button while a browser decision is pending', async () => {
    let resolve!: () => void;
    const pending = new Promise<void>(done => { resolve = done; });
    render(<InstallPrompt />);
    const event = offerInstall(jest.fn(() => pending));
    const button = screen.getByRole('button', { name: 'Install' });
    fireEvent.click(button);
    expect(screen.getByText('Installing...')).toBeInTheDocument();
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(event.prompt).toHaveBeenCalledTimes(1);
    await act(async () => resolve());
    expect(screen.queryByText('Installing...')).toBeNull();
  });

  it('does not report an installation when the native dialog is declined', async () => {
    const onInstall = jest.fn();
    render(<InstallPrompt onInstall={onInstall} />);
    offerInstall(undefined, 'dismissed');
    fireEvent.click(screen.getByRole('button', { name: 'Install' }));
    await waitFor(() => expect(screen.queryByText('Install PromptUp')).toBeNull());
    expect(onInstall).not.toHaveBeenCalled();
    expect(sessionStorage.getItem('pwa-install-dismissed')).toBe('true');
  });
});
