import React from 'react';
import { render, screen, waitFor, act } from '@testing-library/react';
import { isStandalone } from '@/lib/pwa-config';
import PWALaunchScreen from '@/components/pwa/PWALaunchScreen';

const mockThemeContext = { theme: { mode: 'dark' } };
jest.mock('@/lib/themeContext', () => ({ useTheme: () => mockThemeContext }));
jest.mock('@/lib/pwa-config', () => ({ isStandalone: jest.fn() }));

describe('PWALaunchScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(isStandalone).mockReturnValue(true);
    mockThemeContext.theme.mode = 'dark';
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('should render launch screen with default props', () => {
    render(<PWALaunchScreen />);

    expect(screen.getByText('PromptUp')).toBeInTheDocument();
    expect(screen.getByText('AI Chat Platform')).toBeInTheDocument();
  });

  it('should render with custom title and subtitle', () => {
    render(
      <PWALaunchScreen 
        title="Custom App" 
        subtitle="Custom Subtitle" 
      />
    );

    expect(screen.getByText('Custom App')).toBeInTheDocument();
    expect(screen.getByText('Custom Subtitle')).toBeInTheDocument();
  });

  it('should animate progress bar', async () => {
    render(<PWALaunchScreen duration={1000} />);

    // Initially should show "Initializing..."
    expect(screen.getByText('Initializing...')).toBeInTheDocument();

    // Advance time to show different loading states
    act(() => jest.advanceTimersByTime(300));
    await waitFor(() => {
      expect(screen.getByText('Loading components...')).toBeInTheDocument();
    });

    act(() => jest.advanceTimersByTime(300));
    await waitFor(() => {
      expect(screen.getByText('Almost ready...')).toBeInTheDocument();
    });

    act(() => jest.advanceTimersByTime(400));
    await waitFor(() => {
      expect(screen.getByText('Welcome!')).toBeInTheDocument();
    });
  });

  it('should call onComplete after duration', async () => {
    const onComplete = jest.fn();
    render(<PWALaunchScreen duration={1000} onComplete={onComplete} />);

    // Fast-forward past the duration + fade out time
    act(() => jest.advanceTimersByTime(1300));

    await waitFor(() => {
      expect(onComplete).toHaveBeenCalled();
    });
  });

  it('should not render when not in standalone mode', () => {
    jest.mocked(isStandalone).mockReturnValue(false);

    const { container } = render(<PWALaunchScreen />);
    expect(container.firstChild).toBeNull();
  });

  it('should fade out after duration', async () => {
    render(<PWALaunchScreen duration={1000} />);

    const launchScreen = screen.getByRole('status');
    expect(launchScreen).toHaveClass('opacity-100');

    // Fast-forward to when it should start fading
    act(() => jest.advanceTimersByTime(1000));

    await waitFor(() => {
      expect(launchScreen).toHaveClass('opacity-0');
    });
  });

  it('should render logo when logoSrc is provided', () => {
    render(<PWALaunchScreen logoSrc="/test-logo.svg" />);

    const logo = screen.getByAltText('PromptUp');
    expect(logo).toBeInTheDocument();
    expect(logo).toHaveAttribute('src', '/test-logo.svg');
  });

  it('should apply custom className', () => {
    render(<PWALaunchScreen className="custom-launch-screen" />);

    const launchScreen = screen.getByRole('status');
    expect(launchScreen).toHaveClass('custom-launch-screen');
  });

  it('should handle light theme', () => {
    // Temporarily override the theme for this test
    mockThemeContext.theme.mode = 'light';

    render(<PWALaunchScreen />);

    expect(screen.getByRole('status')).toHaveClass('bg-white');
    expect(screen.getByText('PromptUp')).toBeInTheDocument();
    
    // Reset to dark mode for other tests
    mockThemeContext.theme.mode = 'dark';
  });

  it('does not fire a completion callback after unmounting during the fade', () => {
    const onComplete = jest.fn();
    const { unmount } = render(<PWALaunchScreen duration={500} onComplete={onComplete} />);
    act(() => jest.advanceTimersByTime(600));
    unmount();
    act(() => jest.advanceTimersByTime(500));
    expect(onComplete).not.toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('uses the latest callback without restarting the animation', () => {
    const first = jest.fn();
    const last = jest.fn();
    const { rerender } = render(<PWALaunchScreen duration={500} onComplete={first} />);
    act(() => jest.advanceTimersByTime(400));
    rerender(<PWALaunchScreen duration={500} onComplete={last} />);
    act(() => jest.advanceTimersByTime(400));
    expect(first).not.toHaveBeenCalled();
    expect(last).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('respects reduced motion without scheduling timers', () => {
    jest.mocked(window.matchMedia).mockReturnValueOnce({ matches: true } as MediaQueryList);
    const onComplete = jest.fn();
    render(<PWALaunchScreen onComplete={onComplete} />);
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('status')).toBeNull();
    expect(jest.getTimerCount()).toBe(0);
  });
});
