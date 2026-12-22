// electron-forge: `npm run package` builds out/People in my life-darwin-<arch>/People in my life.app
module.exports = {
  packagerConfig: {
    name: "People in my life",
    asar: true,
    icon: "icon", // icon.icns (made from icon.png, a frog from my drawing)
    // No runtime node_modules: React is bundled into dist/ by Vite. Only main.js, server.js, package.json and the built dist/ go into the app.
    ignore: [/^\/(src|data|out|node_modules)(\/|$)/, /^\/(index\.html|dev\.js|vite\.config\.mjs|forge\.config\.js|install-app\.js|icon\.png|icon\.icns|CLAUDE\.md|\.gitignore)$/],
  },
};
