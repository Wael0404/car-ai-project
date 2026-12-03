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

// Through a Cloudflare tunnel (phone on another network):
//  - the app bundle sent as a stream with download progress
//    ("multipart/mixed") crawls (16-70 KB/s: Expo Go stays stuck on
//    "Downloading x%"); sent in one piece it is fast, and the phone accepts
//    both;
//  - the bundle must be compressed HERE: otherwise the PC uploads it whole
//    through the tunnel (7.9 MB instead of 1.4 MB) and Cloudflare only
//    compresses it on the other side, which takes over 30 s on a home
//    connection: Expo Go gives up and shows "Something went wrong".
//  - the fonts (about 2 MB of .ttf files) are not compressed by Metro at
//    all: they are gzipped here (about half the size).
// Only requests that come through Cloudflare (cf-ray header) are changed;
// on the local network nothing changes.
let gzip = null;
try {
  gzip = require("compression")();
} catch {
  // Not installed: the files are sent as they are.
}
const previousEnhance = config.server.enhanceMiddleware;
config.server.enhanceMiddleware = (middleware, server) => {
  const inner = previousEnhance ? previousEnhance(middleware, server) : middleware;
  return (req, res, next) => {
    if (gzip && req.headers["cf-ray"] && req.url.startsWith("/assets/")) {
      req.headers["accept-encoding"] = "gzip";
      return gzip(req, res, () => inner(req, res, next));
    }
    if (req.headers["cf-ray"] && req.url.includes(".bundle")) {
      if (String(req.headers.accept ?? "").includes("multipart/mixed")) req.headers.accept = "application/javascript, */*";
      req.headers["accept-encoding"] = "gzip";
    }
    return inner(req, res, next);
  };
};

module.exports = config;
