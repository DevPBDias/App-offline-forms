import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/features/auth/auth-provider";
import { ServiceWorkerRegister } from "@/components/service-worker-register";
import { SyncManager } from "@/features/sync/sync-manager";
import Footer from "@/components/footer";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "SIGFA - Sistema de gestão de formulários ambientais",
  description: "Sistema SIGFA de cadastro ambiental offline para os Anexos A, B e C",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/logo_sigfa.png", sizes: "1024x1024", type: "image/png" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/logo_sigfa.png", sizes: "1024x1024", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#0f766e",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${inter.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <AuthProvider>
          {children}
          <SyncManager />
          <Footer />
        </AuthProvider>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
