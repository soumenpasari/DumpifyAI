import type { Metadata } from "next";
// import { Inter } from "next/font/google"; // Using default font for now or Shadcn default
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider"
import { Toaster } from "react-hot-toast";
import Providers from "@/components/providers"

// const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Dumpify",
  description: "Media Backup & Organization",
  icons: {
    icon: "/logo/PNG/block-icon-white.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`antialiased bg-background text-foreground`}>
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem
          disableTransitionOnChange
        >
          <Providers>
            {children}
            <Toaster position="bottom-right" />
          </Providers>
        </ThemeProvider>
      </body>
    </html>
  );
}
