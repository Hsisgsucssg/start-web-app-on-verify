import type { PropsWithChildren } from 'react';
import { ScrollViewStyleReset } from 'expo-router/html';

/**
 * Web document shell. The app is dark-only, so the page background is set here
 * (not just on the root view) — otherwise the browser paints light text on white
 * before the app mounts and contrast tools measure that instead.
 */
export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: 'html,body{background-color:#0B1220;color-scheme:dark;}' }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
