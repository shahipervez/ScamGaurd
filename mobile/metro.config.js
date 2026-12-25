const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");

// The API client, the Bangla texts and two small files of drawing logic are shared with the website.
const config = getDefaultConfig(__dirname);
const root = path.resolve(__dirname, "..");
config.watchFolders = [path.join(root, "packages", "api-client", "src"), path.join(root, "web", "app", "lib"), path.join(root, "web", "app", "locales")];
config.resolver.nodeModulesPaths = [path.join(__dirname, "node_modules")];
module.exports = config;
