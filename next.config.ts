import type { NextConfig } from 'next';
// The research recordings are read from disk at request time, so they ship with every route.
const nextConfig: NextConfig = { poweredByHeader: false, outputFileTracingIncludes: { '/*': ['./research/recordings/*.json'] } };
export default nextConfig;
