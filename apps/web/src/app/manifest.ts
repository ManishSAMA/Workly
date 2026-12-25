/** Web app manifest: lets a phone add Workly to the home screen as an app. */
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Workly",
    short_name: "Workly",
    description: "Hire skilled workers nearby, or find work near you.",
    start_url: "/",
    display: "standalone",
    background_color: "#f1ede4",
    theme_color: "#f1ede4",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
