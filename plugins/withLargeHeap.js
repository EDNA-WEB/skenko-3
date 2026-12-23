// Väčšia pamäť pre appku – skenovanie strán v plnom rozlíšení (A4 pri 300 DPI).
const { withAndroidManifest } = require('expo/config-plugins');
module.exports = function withLargeHeap(config) {
  return withAndroidManifest(config, (c) => {
    const app = c.modResults.manifest.application?.[0];
    if (app) app.$['android:largeHeap'] = 'true';
    return c;
  });
};
