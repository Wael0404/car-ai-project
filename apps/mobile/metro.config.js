const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// three.js' CommonJS entry (picked by @react-three/fiber's require("three"))
// calls process.emitWarning, which does not exist in React Native and crashes
// the app. Always resolve "three" to its ES module build instead.
const threeModule = path.join(__dirname, "node_modules/three/build/three.module.js");

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === "three") {
    return { type: "sourceFile", filePath: threeModule };
  }
  return context.resolveRequest(context, moduleName, platform);
};

// Through a Cloudflare tunnel (phone on another network), the app bundle
// sent as a stream with download progress ("multipart/mixed") is compressed
// on the fly by Cloudflare and crawls (16-70 KB/s: Expo Go stays stuck on
// "Downloading x%"). Sent in one piece it takes a few seconds, and the phone
// accepts both. Only requests that come through Cloudflare (cf-ray header)
// are changed; on the local network the progress bar stays.
const previousEnhance = config.server.enhanceMiddleware;
config.server.enhanceMiddleware = (middleware, server) => {
  const inner = previousEnhance ? previousEnhance(middleware, server) : middleware;
  return (req, res, next) => {
    if (req.headers["cf-ray"] && req.url.includes(".bundle") && String(req.headers.accept ?? "").includes("multipart/mixed")) {
      req.headers.accept = "application/javascript, */*";
    }
    return inner(req, res, next);
  };
};

module.exports = config;
