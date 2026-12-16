# People in my life

A small personal app for keeping notes about the people in your life: their interests, things you did together, and a photo. Each person gets a mind map of their interests.

Everything stays on your computer. There are no accounts, no cloud and no analytics.

## Install the Mac app

You need [Node.js](https://nodejs.org) 18 or newer.

```
git clone <this repo>
cd people-in-my-life
npm install
npm run package
```

That builds the app at `out/People in my life-darwin-arm64/People in my life.app` (on an Intel Mac the folder ends in `x64`).

1. Drag **People in my life.app** into your Applications folder.
2. The first time, right-click it and choose **Open**, then **Open** again. The app isn't signed with an Apple developer account, so macOS asks once. After that it opens normally.

Your data is saved in `~/Library/Application Support/People in my life/data/`. To update the app after changing the code, run `npm run install-app`. It builds the app, backs up your data to `~/Library/Application Support/People in my life/backups/`, and replaces the copy in Applications. Your data is kept.

## Hidden people

Press **Hide** at the bottom of someone's page to move them to the **Hidden** tab. The first time, you set a password for it. The tab locks when you go back to People, press Lock, quit the app, or after 3 minutes without activity. To bring someone back, open them in the Hidden tab and press **Unhide**.

In the Mac app, you can also open the Hidden tab with Touch ID once the password is set.

The password keeps hidden people off the screen. It doesn't encrypt their files, which stay readable in the data folder. If you forget it, quit the app, delete `settings.json` in the data folder and set a new one.

## Run it in the browser instead

```
npm install
npm run dev
```

Then open http://localhost:5173. This uses the same data folder as the app.

## Try it with sample data

```
npm run dev:mock
```

This uses the three made-up people in `mock-data/` instead of your own data. Changes you make are saved into `mock-data/`, so don't commit them unless you mean to.

## Where data lives

| | Folder |
|---|---|
| macOS | `~/Library/Application Support/People in my life/data/` |
| Other systems | `data/` in this folder |
| Anywhere | set `DATA_DIR=/some/folder` to choose |

The `data/` folder in this repo is ignored by git, so your own people and photos never get committed.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | UI on http://localhost:5173 with live reload; API server restarts on changes |
| `npm run dev:mock` | The same, using `mock-data/` |
| `npm run app` | Opens the current code in an app window, without building the `.app` |
| `npm run package` | Builds the Mac app into `out/` |
| `npm run install-app` | Builds the Mac app, backs up your data and installs it in Applications |
| `npm run build` then `npm start` | Serves the built UI at http://localhost:3000 |
