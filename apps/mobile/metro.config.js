const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// O SQLite da versão web é um arquivo WebAssembly.
config.resolver.assetExts.push('wasm');

module.exports = config;
