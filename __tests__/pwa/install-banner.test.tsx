import { act, render, screen, fireEvent } from '@testing-library/react';
import InstallBanner from '@/components/pwa/InstallBanner';
import { offerInstall } from './install-event';

const heading = 'Install PromptUp for a better experience';
const advance = (ms = 2000) => act(() => jest.advanceTimersByTime(ms));

describe('InstallBanner', () => {
  const track = jest.fn();
  beforeEach(() => {
    jest.useFakeTimers();
    localStorage.clear();
    sessionStorage.clear();
    Object.assign(window, { gtag: track });
    track.mockClear();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('waits two seconds before showing an available offer', () => {
    render(<InstallBanner />);
    offerInstall();
    advance(1999);
    expect(screen.queryByText(heading)).toBeNull();
    advance(1);
    expect(screen.getByText(heading)).toBeInTheDocument();
  });

  it.each([
    ['Dismiss permanently', 'pwa-banner-dismissed', 'localStorage'],
    ['Later', 'pwa-banner-session-dismissed', 'sessionStorage'],
  ] as const)('remembers %s across mounts', (name, key, storage) => {
    const onDismiss = jest.fn();
    const { unmount } = render(<InstallBanner onDismiss={onDismiss} />);
    offerInstall();
    advance();
    fireEvent.click(screen.getByRole('button', { name }));
    expect(window[storage].getItem(key)).toBe('true');
    expect(onDismiss).toHaveBeenCalledTimes(1);
    unmount();
    render(<InstallBanner />);
    offerInstall();
    advance();
    expect(screen.queryByText(heading)).toBeNull();
  });

  it('tracks the browser choice and calls onInstall', async () => {
    const onInstall = jest.fn();
    render(<InstallBanner onInstall={onInstall} />);
    offerInstall();
    advance();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Install' })); });
    expect(track).toHaveBeenCalledWith('event', 'pwa_install_prompt', {
      event_category: 'PWA', event_label: 'accepted', custom_parameter_1: 'banner',
    });
    expect(onInstall).toHaveBeenCalledTimes(1);
  });

  it.each([undefined, 'bottom'] as const)('uses the correct placement for %s', variant => {
    render(<InstallBanner variant={variant} />);
    offerInstall();
    advance();
    expect(screen.getByText(heading).closest('.fixed')).toHaveClass(variant ? 'bottom-0' : 'top-0');
  });

  it('cancels delayed display if installation completes elsewhere', () => {
    render(<InstallBanner />);
    offerInstall();
    fireEvent(window, new Event('appinstalled'));
    advance();
    expect(screen.queryByText(heading)).toBeNull();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('still dismisses when storage is restricted', () => {
    const denied = () => { throw new Error('Storage unavailable'); };
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(denied);
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(denied);
    render(<InstallBanner />);
    offerInstall();
    advance();
    fireEvent.click(screen.getByText('Later'));
    expect(screen.queryByText(heading)).toBeNull();
  });
});
