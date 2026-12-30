# angelawang.ca

A 3D walk through Waterloo, Toronto and New York along one path. Scroll, swipe or drag the bar to move; the picture starts blank, and each building is drawn line by line and then coloured as you reach it. At the end the cat climbs into a rocket and the drawing gives way to space. Plain HTML, CSS and JavaScript, no build step.

A password screen keeps casual visitors out while the site is unfinished, and each browser remembers it once entered. It is not real security: the files here are public. To open the site to everyone, remove the `gate` form and `class="locked"` from `index.html`, call `start()` in their place, and take out the `noindex` tag.

- `index.html`: the header, the password screen and the words in space
- `space.js`: the launch at the end of the walk, and the space scene
- `friends.js`: the animals that join the walk
- `monuments.js`: the landmarks (Empire State, Chrysler, New York Times Building, CN Tower, Rogers Centre, City Hall, Times Square, Engineering 7 and more), built from their real proportions
- `bridge.js`: the Brooklyn Bridge and the Statue of Liberty
- `skyline.js`: what stands behind each city
- `nature.js`: moving water, grass, clouds and Niagara Falls
- `trees.js`: grows the trees, branch by branch and leaf by leaf
- `vehicles.js`: the ION train, the TTC streetcar and the taxis
- `city.js`: footprints and heights of the real buildings around them, made by `tools/city.py`
- `world.js`: the 3D map, characters and controls and the day and night lighting (three.js, copy in `vendor/`), the pen strokes, and the paper and colour pass at the end of the file
- `style.css`: colours and layout
- `models/`: 3D models, built by the Blender scripts in `tools/`
- `CNAME`: the custom domain for GitHub Pages

Run it locally with `python3 -m http.server`, then open http://localhost:8000.

Building data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) and [Overture Maps](https://overturemaps.org), under the ODbL.

Fonts, all under the SIL Open Font License: Playfair Display, Overpass, Montserrat (only the letters on the Waterloo sign) and `ny-slab`, a renamed cut of Cutive by The Cutive Project Authors holding only the letters on the New York sign.
