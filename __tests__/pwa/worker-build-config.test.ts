import withPWA from 'next-pwa';
import '../../next.config';

jest.mock('next-pwa', () => jest.fn(() => (config: unknown) => config));

describe('App Router worker build', () => {
  const options = jest.mocked(withPWA).mock.calls[0][0];

  it('excludes the non-public manifest without dropping browser assets', () => {
    const excluded = (file: string) =>
      (options.buildExcludes as RegExp[]).some(pattern => pattern.test(file));
    expect(excluded('app-build-manifest.json')).toBe(true);
    expect(excluded('static/chunks/app/page.js')).toBe(false);
    expect(options.dynamicStartUrl).toBe(false);
  });

  it('leaves registration, activation and reload decisions to the app', () => {
    expect(options).toMatchObject({
      register: false,
      skipWaiting: false,
      clientsClaim: true,
      reloadOnOnline: false,
    });
  });

  it('does not put account responses into runtime asset caches', () => {
    const rules = options.runtimeCaching as { urlPattern: RegExp }[];
    for (const url of ['https://example.com/api/profile', 'https://example.com/chat?_rsc=1']) {
      expect(rules.some(rule => rule.urlPattern.test(url))).toBe(false);
    }
  });
});
