# swq1999.github.io

My portfolio, built like a device. A ribbon cable runs from a 3D lift sensor down the page and plugs one wire into each section.
[Visit it](https://swq1999.github.io/).

Plain HTML, CSS and JavaScript with no libraries and no build step. To run it locally:

```bash
python3 -m http.server 8000
```

| Where | What |
| --- | --- |
| `index.html` | All the words, one `<section>` per wire. |
| `css/site.css` | Layout, the dark and light themes and the seven wire colours (`--w0` to `--w6`). |
| `js/main.js` | Navigation, quick menu, theme switch and contact form. |
| `js/iso.js` | The small 3D drawing kit and the loop that pauses when nothing moves. |
| `js/device.js` | The lift sensor at the top of the page. |
| `js/lab.js`, `js/detector.js` | The lift demo, and the simulator and the floor and direction detector behind it. |
| `js/figures.js` | The hand, the squat counter and the small project drawings. |
| `js/camera.js`, `js/hand-pose.js` | Hand tracking, loaded only when the camera is switched on. |
| `js/hangman.js` | The game, loaded when it is opened. |
| `images/ResumeSWQ.pdf` | The CV behind the download buttons. Replace the file to update it. |

Tests: `node tests/detector.test.mjs` and `node tests/fingers.test.mjs`.
