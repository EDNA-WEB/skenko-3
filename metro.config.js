const { getDefaultConfig } = require('expo/metro-config');
const config = getDefaultConfig(__dirname);
// webové editory (SKENKO Text, Sheets, PDF) sa balia ako súbory
config.resolver.assetExts.push('html');
module.exports = config;
