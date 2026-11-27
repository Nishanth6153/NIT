import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return { name: "Malar Foods Operations", short_name: "Malar Ops", description: "Factory order and production operations", start_url: "/", display: "standalone", background_color: "#f5f6f1", theme_color: "#173d32", lang: "en-IN", dir: "ltr", icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }] };
}
