import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "US Power Grid — Live",
  description:
    "A live, national view of the US electric grid: generation mix, demand, prices, and interregional flows across all major ISOs.",
};

// Set the theme before paint to avoid a flash; default to the dark control-room look.
const themeScript = `(function(){try{var t=localStorage.getItem('grid-theme')||'dark';document.documentElement.setAttribute('data-theme',t);}catch(e){document.documentElement.setAttribute('data-theme','dark');}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
