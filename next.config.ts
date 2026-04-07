import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Ajustando para a chave que o Next.js 16 reconhece oficialmente
  experimental: {
    serverActions: {
      allowedOrigins: ["http://localhost:3000", "http://127.0.0.1:3000"],
    },
  },
  
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'i.scdn.co' },
      { protocol: 'https', hostname: '*.spotifycdn.com' },
    ],
  },
};

export default nextConfig;