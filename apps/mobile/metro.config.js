const { getDefaultConfig } = require("expo/metro-config");

// Expo's default config already understands pnpm/npm workspaces (the repo uses a hoisted node_modules).
const config = getDefaultConfig(__dirname);

module.exports = config;
