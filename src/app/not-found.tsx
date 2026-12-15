import "./globals.css";

// Paths without a locale prefix are redirected by the proxy; this is the last-resort 404.
export default function RootNotFound() {
  return (
    <html lang="hu">
      <body style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#faf5ea", color: "#1c1b1a", fontFamily: "system-ui, sans-serif", textAlign: "center", padding: 24 }}>
        <main>
          <p style={{ fontSize: 14, letterSpacing: "0.08em", textTransform: "uppercase" }}>404</p>
          <h1 style={{ fontSize: 32, margin: "8px 0 24px" }}>Valentino</h1>
          <p>
            <a href="/hu">Magyar</a> · <a href="/sr">Srpski</a> · <a href="/en">English</a>
          </p>
        </main>
      </body>
    </html>
  );
}
