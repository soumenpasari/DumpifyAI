import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      {
        source: '/api/media/:path*',
        destination: 'http://localhost:5000/api/media/:path*',
      },
      {
        source: '/api/blueprints/:path*',
        destination: 'http://localhost:5000/api/blueprints/:path*',
      },
      {
        source: '/api/dashboard/:path*',
        destination: 'http://localhost:5000/api/dashboard/:path*',
      },
      {
        source: '/api/user/:path*',
        destination: 'http://localhost:5000/api/user/:path*',
      },
      {
        source: '/api/albums/:path*',
        destination: 'http://localhost:5000/api/albums/:path*',
      },
    ];
  },
};

export default nextConfig;
