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
  title: "SIGA - Formularios Ambientais",
  description: "Cadastro ambiental offline para Anexos A, B e C",
  manifest: "/manifest.webmanifest",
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
