import { fireEvent } from '@testing-library/react';

export function offerInstall(prompt = jest.fn(async () => {}), outcome = 'accepted') {
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
    prompt,
    userChoice: Promise.resolve({ outcome, platform: 'web' }),
  });
  fireEvent(window, event);
  return event;
}
