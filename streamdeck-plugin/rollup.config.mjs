import commonjs from '@rollup/plugin-commonjs';
import nodeResolve from '@rollup/plugin-node-resolve';

const sdPlugin = 'com.chenzorama.overlay.sdPlugin';

const config = {
  input: 'src/plugin.js',
  output: {
    file: `${sdPlugin}/bin/plugin.js`,
    sourcemap: Boolean(process.env.ROLLUP_WATCH),
  },
  plugins: [
    {
      name: 'watch-manifest',
      buildStart() {
        this.addWatchFile(`${sdPlugin}/manifest.json`);
      },
    },
    nodeResolve({
      browser: false,
      exportConditions: ['node'],
      preferBuiltins: true,
    }),
    commonjs(),
    {
      // Stream Deck runs bin/plugin.js on its own, so it needs to be marked as an ES module.
      name: 'emit-module-package-file',
      generateBundle() {
        this.emitFile({ fileName: 'package.json', source: '{ "type": "module" }', type: 'asset' });
      },
    },
  ],
};

export default config;
