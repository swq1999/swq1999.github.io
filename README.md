# swq1999.github.io

My portfolio, built as a building. Scrolling rides the lift from floor 5 down to the ground.
[Visit it](https://swq1999.github.io/).

Plain HTML, CSS and JavaScript with no build step. To run it locally:

```bash
python3 -m http.server 8000
```

| Where | What |
| --- | --- |
| `index.html` | All the words. Each floor is one `<section>`. |
| `css/site.css` | Layout and the wall colour of each floor (`.f5` to `.f0`). |
| `js/site.js` | Riding between floors, the squat counter, the contact form. |
| `js/detector.js` | The lift simulator and floor detector on floor 4. |
| `js/hands.js` | Camera hand tracking, loaded only when it is switched on. |
| `images/ResumeSWQ.pdf` | The CV behind the download buttons. Replace the file to update it. |

Tests: `node tests/detector.test.mjs` and `node tests/fingers.test.mjs`.
