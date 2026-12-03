/** Fallback 404 for URLs outside any locale (e.g. a mistyped /xyz before the locale redirect). */
import Link from "next/link";

export default function NotFound() {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui", display: "grid", placeItems: "center", minHeight: "100vh" }}>
        <p>
          Page not found. <Link href="/">Go home</Link>
        </p>
      </body>
    </html>
  );
}
