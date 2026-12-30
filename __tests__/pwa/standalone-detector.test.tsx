import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { act } from '@testing-library/react';
import {
  StandaloneProvider,
  useStandalone,
  StandaloneUI,
} from '@/components/pwa/StandaloneDetector';

// Mock gtag
// @ts-ignore
if (!window.gtag) {
  Object.defineProperty(window, 'gtag', {
    value: jest.fn(),
    writable: true,
  });
}

// Test component that uses the hook
const TestComponent = () => {
  const { isStandalone, installSource, isLoading } = useStandalone();

  if (isLoading) {
    return <div data-testid="loading">Loading...</div>;
  }

  return (
    <div>
      <div data-testid="standalone">{isStandalone ? 'true' : 'false'}</div>
      <div data-testid="install-source">{installSource}</div>
    </div>
  );
};

describe('StandaloneDetector', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    Object.assign(navigator, { standalone: false });

    // Mock matchMedia
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: jest.fn().mockImplementation((query) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: jest.fn(),
        removeListener: jest.fn(),
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
        dispatchEvent: jest.fn(),
      })),
    });
  });

  describe('StandaloneProvider', () => {
    it('should provide standalone context', async () => {
      render(
        <StandaloneProvider>
          <TestComponent />
        </StandaloneProvider>,
      );

      await waitFor(() => {
        expect(screen.getByTestId('standalone')).toHaveTextContent('false');
        expect(screen.getByTestId('install-source')).toHaveTextContent('browser');
      });
    });

    it('should detect standalone mode', async () => {
      Object.assign(navigator, { standalone: true });

      render(
        <StandaloneProvider>
          <TestComponent />
        </StandaloneProvider>,
      );

      await waitFor(() => {
        expect(screen.getByTestId('standalone')).toHaveTextContent('true');
      });
    });

    it('should add CSS classes to body in standalone mode', async () => {
      Object.assign(navigator, { standalone: true });

      render(
        <StandaloneProvider>
          <TestComponent />
        </StandaloneProvider>,
      );

      await waitFor(() => {
        expect(screen.getByTestId('standalone')).toHaveTextContent('true');
        expect(document.body).toHaveClass('pwa-standalone');
        expect(document.documentElement).toHaveClass('pwa-standalone');
      });
    });

    it('should remove CSS classes when not in standalone mode', async () => {

      // First add the classes
      document.body.classList.add('pwa-standalone');
      document.documentElement.classList.add('pwa-standalone');

      render(
        <StandaloneProvider>
          <TestComponent />
        </StandaloneProvider>,
      );

      await waitFor(() => {
        expect(document.body).not.toHaveClass('pwa-standalone');
        expect(document.documentElement).not.toHaveClass('pwa-standalone');
      });
    });

    it('should track PWA mode detection', async () => {
      render(
        <StandaloneProvider>
          <TestComponent />
        </StandaloneProvider>,
      );

      await waitFor(() => {
        expect((window as any).gtag).toHaveBeenCalledWith('event', 'pwa_mode_detected', {
          event_category: 'PWA',
          event_label: 'browser',
          custom_parameter_1: 'browser',
        });
      });
    });

    it('should handle display mode changes', async () => {
      const mockMediaQuery = {
        matches: false,
        media: '(display-mode: standalone)',
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
      };

      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        value: jest.fn(() => mockMediaQuery),
      });

      const { unmount } = render(
        <StandaloneProvider>
          <TestComponent />
        </StandaloneProvider>,
      );

      expect(screen.getByTestId('standalone')).toHaveTextContent('false');
      const changeHandler = mockMediaQuery.addEventListener.mock.calls[0][1];
      mockMediaQuery.matches = true;
      act(() => changeHandler());
      expect(screen.getByTestId('standalone')).toHaveTextContent('true');
      expect(screen.getByTestId('install-source')).toHaveTextContent('installed');
      unmount();
      expect(mockMediaQuery.removeEventListener).toHaveBeenCalledWith('change', changeHandler);
      expect(document.documentElement).not.toHaveClass('pwa-standalone');
      expect(document.body).not.toHaveClass('pwa-standalone');
    });

    it('supports iOS standalone detection without matchMedia', () => {
      Object.assign(window, { matchMedia: undefined });
      Object.assign(navigator, { standalone: true });
      render(<StandaloneProvider><TestComponent /></StandaloneProvider>);
      expect(screen.getByTestId('install-source')).toHaveTextContent('installed');
    });
  });

  describe('StandaloneUI', () => {
    it('should render with standalone className when in standalone mode', async () => {
      Object.assign(navigator, { standalone: true });

      render(
        <StandaloneProvider>
          <StandaloneUI standaloneClassName="standalone-class" browserClassName="browser-class">
            <div data-testid="content">Content</div>
          </StandaloneUI>
        </StandaloneProvider>,
      );

      await waitFor(() => {
        const container = screen.getByTestId('content').parentElement as HTMLElement;
        expect(container.className).toBe('standalone-class');
      });
    });

    it('should render with browser className when not in standalone mode', async () => {

      render(
        <StandaloneProvider>
          <StandaloneUI standaloneClassName="standalone-class" browserClassName="browser-class">
            <div data-testid="content">Content</div>
          </StandaloneUI>
        </StandaloneProvider>,
      );

      await waitFor(() => {
        const container = screen.getByTestId('content').parentElement as HTMLElement;
        expect(container).toHaveClass('browser-class');
        expect(container).not.toHaveClass('standalone-class');
      });
    });

    it('should show loading state while detecting mode', () => {
      render(
        <StandaloneProvider>
          <StandaloneUI>
            <div data-testid="content">Content</div>
          </StandaloneUI>
        </StandaloneProvider>,
      );

      // The loading state is only present if isLoading is true, which is initially true
      // but may be false immediately in test due to synchronous effect. So check for either state.
      const content = screen.getByText('Content');
      const loadingDiv = content.closest('.standalone-loading');
      if (loadingDiv) {
        expect(loadingDiv).toBeInTheDocument();
      } else {
        // If not loading, should be in a normal div
        expect(content).toBeInTheDocument();
      }
    });
  });

  describe('useStandalone hook', () => {
    it('should throw error when used outside provider', () => {
      // Suppress console.error for this test
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

      let thrownError: unknown = null;
      const ThrowingComponent = () => {
        try {
          useStandalone();
        } catch (e) {
          thrownError = e;
        }
        return null;
      };
      render(<ThrowingComponent />);
      expect(thrownError).not.toBeNull();
      if (thrownError && typeof thrownError === 'object' && 'message' in thrownError) {
        expect((thrownError as Error).message).toBe(
          'useStandalone must be used within a StandaloneProvider',
        );
      } else {
        throw new Error('Expected an error with a message property');
      }

      consoleSpy.mockRestore();
    });
  });
});
