import type { Metadata, Viewport } from 'next';
import PWAManager from '@/components/pwa/PWAManager';
import { ThemeProvider } from '@/lib/themeContext';
import { AuthProvider } from '@/lib/auth';
import { siteUrl } from '@/lib/project';
import '@fontsource-variable/inter';
import './globals.css';

const title = 'PromptUp | Compare AI responses';
const description =
  'See how different AI models answer the same prompt. Review answers side by side, hide the model names and save prompts for later.';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: title, template: '%s | PromptUp' },
  description,
  applicationName: 'PromptUp',
  manifest: '/manifest.json',
  icons: { icon: '/brand.svg', apple: '/icons/icon-192x192.svg' },
  appleWebApp: { capable: true, title: 'PromptUp', statusBarStyle: 'black-translucent' },
  openGraph: { type: 'website', siteName: 'PromptUp', title, description, images: ['/og.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/og.png'] },
};

export const viewport: Viewport = { themeColor: '#0b0b11', viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body>
        <AuthProvider>
          <ThemeProvider>
            <PWAManager showInstallBanner={false}>{children}</PWAManager>
          </ThemeProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
