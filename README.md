# dexmlabs.app

Static files for dexmlabs.app. GitHub Pages serves this directory, except `archive/`, which the publish workflow leaves out.

```
python3 -m http.server
```

`python3 build/gen.py` writes the home page, the policy pages, the 404, `sitemap.xml`, `robots.txt` and `llms.txt`.
