# Astro Starter Kit: Minimal

```sh
npm create astro@latest -- --template minimal
```

> 🧑‍🚀 **Seasoned astronaut?** Delete this file. Have fun!

## 🚀 Project Structure

Inside of your Astro project, you'll see the following folders and files:

```text
/
├── public/
├── src/
│   └── pages/
│       └── index.astro
└── package.json
```

Astro looks for `.astro` or `.md` files in the `src/pages/` directory. Each page is exposed as a route based on its file name.

There's nothing special about `src/components/`, but that's where we like to put any Astro/React/Vue/Svelte/Preact components.

Any static assets, like images, can be placed in the `public/` directory.

## 🧞 Commands

All commands are run from the root of the project, from a terminal:

| Command                   | Action                                           |
| :------------------------ | :----------------------------------------------- |
| `npm install`             | Installs dependencies                            |
| `npm run dev`             | Starts local dev server at `localhost:4321`      |
| `npm run build`           | Build your production site to `./dist/`          |
| `npm run preview`         | Preview your build locally, before deploying     |
| `npm run astro ...`       | Run CLI commands like `astro add`, `astro check` |
| `npm run astro -- --help` | Get help using the Astro CLI                     |

## 👀 Want to learn more?

Feel free to check [our documentation](https://docs.astro.build) or jump into our [Discord server](https://astro.build/chat).

## Blog listing and search

`/` and `/blog/` render one date-and-title list via `BlogIndex.astro`. Do not add series cards, standalone/series headings, or description previews: the author requested a minimal list with search instead. Article descriptions remain metadata for RSS; the article layout does not repeat an abstract.

`/search-index.json` is generated at build time from each published article's title, tags, and Markdown body. Search loads this index on the first nonempty query, normalizes Unicode and case, and matches all whitespace-separated terms. Empty input restores every post. Without JavaScript or when fetching fails, article links remain accessible. Search runs in the browser and requires no external service.

Series metadata and navigation were removed. Former series URLs redirect to the home page via `public/_redirects`; article URLs remain unchanged.
