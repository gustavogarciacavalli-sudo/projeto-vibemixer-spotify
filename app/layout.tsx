import "./globals.css";
import AuthProvider from "./provider";
import { getServerSession } from "next-auth/next";
import { authOptions } from "../lib/auth";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "VibeMixer",
  description: "Playlists inteligentes dos seus artistas favoritos.",
  icons: {
    icon: "/favicon.png",
  },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession(authOptions);

  return (
    <html lang="pt-br">
      <body className="bg-black">
        <AuthProvider session={session}>{children}</AuthProvider>
      </body>
    </html>
  );
}