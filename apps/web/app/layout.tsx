import "@fontsource/archivo-black/latin-400.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "@fontsource/dm-sans/latin-400.css";
import "@fontsource/dm-sans/latin-700.css";
import "./style.css";

export const metadata = {
  icons: { apple: "/icon-192.png" },
  title: "Krikbuzz Live · India vs Australia",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
import "./screens.css";
import "./flows.css";
