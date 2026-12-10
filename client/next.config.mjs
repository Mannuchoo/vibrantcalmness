/** @type {import('next').NextConfig} */
const isGitHubPagesBuild = process.env.GITHUB_ACTIONS === "true";
const basePath = isGitHubPagesBuild ? "/vibrantcalmness" : "";

const nextConfig = {
  reactStrictMode: true,
  ...(isGitHubPagesBuild && {
    output: "export",
    basePath,
    trailingSlash: true,
    images: { unoptimized: true },
    env: { NEXT_PUBLIC_BASE_PATH: basePath },
  }),
};

export default nextConfig;
