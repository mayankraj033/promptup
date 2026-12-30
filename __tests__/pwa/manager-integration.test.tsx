import { act, fireEvent, render, screen } from '@testing-library/react';
import PWAManager from '@/components/pwa/PWAManager';
import { offerInstall } from './install-event';

jest.mock('@/lib/themeContext', () => ({ useTheme: () => ({ theme: { mode: 'dark' } }) }));

describe('PWA overlays with the real display provider', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    jest.useFakeTimers();
  });

  afterEach(() => {
    Object.assign(navigator, { standalone: false });
    jest.useRealTimers();
  });

  it('captures an early install event and preserves a draft across a dismissal', () => {
    render(
      <PWAManager showInstallBanner={false}>
        <input aria-label="Draft" />
      </PWAManager>,
    );
    const draft = screen.getByLabelText('Draft');
    fireEvent.change(draft, { target: { value: 'Keep this prompt' } });
    offerInstall();
    expect(screen.queryByText('Install PromptUp')).toBeNull();
    act(() => jest.advanceTimersByTime(5000));
    fireEvent.click(screen.getByLabelText('Dismiss install prompt'));
    act(() => jest.advanceTimersByTime(5000));
    expect(screen.queryByText('Install PromptUp')).toBeNull();
    expect(screen.getByLabelText('Draft')).toBe(draft);
    expect(draft).toHaveValue('Keep this prompt');
  });

  it('leaves the launch screen mounted for its fade and never replaces the app', () => {
    Object.assign(navigator, { standalone: true });
    render(<PWAManager launchScreenDuration={500}><main>Chat</main></PWAManager>);
    const chat = screen.getByRole('main');
    expect(screen.getByRole('status')).toHaveClass('opacity-100');
    act(() => jest.advanceTimersByTime(500));
    expect(screen.getByRole('status')).toHaveClass('opacity-0');
    act(() => jest.advanceTimersByTime(300));
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByRole('main')).toBe(chat);
  });
});
