import "./globals.css";
import Nav from "../components/Nav.jsx";
import { CartProvider } from "../lib/cartContext.jsx";

export const metadata = {
  title: "Vibrantcalmness — Stays, Experiences & Local Finds",
  description: "Explore stays, experiences and local finds across Kenya.",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" data-theme="light">
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try {
              const savedTheme = localStorage.getItem("vibrantcalmness-theme");
              if (savedTheme === "light" || savedTheme === "dark") {
                document.documentElement.dataset.theme = savedTheme;
              }
            } catch (error) {
              console.error("Unable to load saved theme preference.", error);
            }`,
          }}
        />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          href="https://fonts.googleapis.com/css2?family=Petrona:ital,wght@0,500;0,600;0,700;1,500&family=Manrope:wght@400;500;600;700;800&family=Space+Mono:wght@400;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <CartProvider>
          <Nav />
          {children}
        </CartProvider>
      </body>
    </html>
  );
}
