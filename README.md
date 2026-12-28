# angelawang.ca

A 3D walk through Waterloo, Toronto and New York along one path. Scroll, swipe or drag the bar to move; the picture starts blank and fills in as you go. Plain HTML, CSS and JavaScript, no build step.

- `index.html`: the header and the career panel
- `landmarks.js`: the captions that appear beside landmarks
- `world.js`: the 3D map, characters and controls and the day and night lighting (three.js, copy in `vendor/`), and the pencil drawing pass at the end of the file
- `style.css`: colours and layout
- `models/`: 3D models, built by the Blender scripts in `tools/`
- `CNAME`: the custom domain for GitHub Pages

Run it locally with `python3 -m http.server`, then open http://localhost:8000.
