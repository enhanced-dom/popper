import webpackConfigFactory from '@enhanced-dom/webpack'
import { globSync } from 'fs'
import path from 'path'

// layered: each stylesheet is an adoptable CSSStyleSheet (webcomponents) and a @layer-wrapped css file (react / plain pages)
const filePaths = globSync('./src/**/*.pcss')

export default (_, argv) =>
  filePaths.length
    ? webpackConfigFactory.configs.typedStylesConfigFactory({
        layer: true,
        filePaths: filePaths.map((filePath) => `./${filePath}`),
        outputPath: argv.mode !== 'none' ? path.resolve('./dist') : undefined,
      })
    : []
