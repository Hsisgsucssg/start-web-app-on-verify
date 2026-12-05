import type { PropsWithChildren } from 'react';
import { ScrollViewStyleReset } from 'expo-router/html';

/**
 * Web document shell. The background is painted here (not only on the root
 * view) for both themes, so the first frame never flashes the wrong canvas
 * behind the app while fonts and JS load.
 */
export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <meta
          name="description"
          content="FormFit compresses, resizes and converts images to PDF on your device — no uploads, no accounts."
        />
        <meta name="theme-color" content="#080F19" />
        <ScrollViewStyleReset />
        <style
          dangerouslySetInnerHTML={{
            __html: `
html,body{background-color:#F7F9FC;color-scheme:light;}
@media (prefers-color-scheme: dark){html,body{background-color:#080F19;color-scheme:dark;}}
#root{display:flex;min-height:100%;}
          `,
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
