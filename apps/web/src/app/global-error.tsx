"use client";
/** Last resort: the root layout itself failed, so there are no styles or translations here. */
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui", display: "grid", placeItems: "center", minHeight: "100vh", textAlign: "center" }}>
        <div role="alert">
          <h1>Workly has a problem</h1>
          <p>Please try again. कृपया फिर से कोशिश करें।</p>
          <button type="button" onClick={reset} style={{ minHeight: 48, padding: "0 24px", font: "inherit" }}>
            Try again / फिर से कोशिश करें
          </button>
        </div>
      </body>
    </html>
  );
}
