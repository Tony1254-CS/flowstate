import { Outlet, Link, createRootRoute, HeadContent, Scripts } from "@tanstack/react-router";

import appCss from "../styles.css?url";
import { SessionProvider } from "@/lib/session-context";
import { ThemeProvider } from "@/lib/theme";
import { OfflineBanner } from "@/components/OfflineBanner";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ServiceWorkerRegistrar } from "@/lib/register-sw";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: "FlowState" },
      { title: "FlowState — Cognitive Flow Engine for Adaptive Learning" },
      { name: "description", content: "FlowState is a real-time Cognitive Flow Engine. It senses your focus, confusion and stress through your webcam and adapts the learning interface to keep you in flow." },
      { name: "author", content: "FlowState" },
      { name: "theme-color", content: "#0c1418" },
      { property: "og:title", content: "FlowState — Cognitive Flow Engine for Adaptive Learning" },
      { property: "og:description", content: "FlowState is a real-time Cognitive Flow Engine. It senses your focus, confusion and stress through your webcam and adapts the learning interface to keep you in flow." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:title", content: "FlowState — Cognitive Flow Engine for Adaptive Learning" },
      { name: "twitter:description", content: "FlowState is a real-time Cognitive Flow Engine. It senses your focus, confusion and stress through your webcam and adapts the learning interface to keep you in flow." },
      { property: "og:image", content: "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/ddb9762d-af4d-44de-9f21-2495dd78a485/id-preview-9d3501a6--c97810e4-09d6-417b-a5d4-ded6d9322632.lovable.app-1783071791868.png" },
      { name: "twitter:image", content: "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/ddb9762d-af4d-44de-9f21-2495dd78a485/id-preview-9d3501a6--c97810e4-09d6-417b-a5d4-ded6d9322632.lovable.app-1783071791868.png" },
    ],
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Sora:wght@400;500;600;700&family=Manrope:wght@300;400;500;600;700&display=swap" },
      { rel: "stylesheet", href: appCss },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      {
        rel: "icon",
        type: "image/svg+xml",
        href: "/icon.svg",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  return (
    <ThemeProvider>
      <SessionProvider>
        <ServiceWorkerRegistrar />
        <OfflineBanner />
        <div className="fixed right-4 top-4 z-40">
          <ThemeToggle />
        </div>
        <Outlet />
      </SessionProvider>
    </ThemeProvider>
  );
}
