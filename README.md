# AI101 Image Lab

Live site: <https://kundjanasith.github.io/kus_ai101/>

A small website where students build an image classifier from start to finish:

1. **Data**: upload pictures or record them with the camera, and label them.
2. **Train**: choose settings and train a model, with live learning curves.
3. **Results**: accuracy, learning curves, confusion table and the model's mistakes.
4. **Test**: choose a saved model and run it on the live camera or on one picture.

Everything runs in the browser with TensorFlow.js. There is no server and no build
step. Pictures and models are saved in the browser and never uploaded, so use
**Download dataset** and **Download model** to move work to another computer.
On a shared computer, the next person using the same browser profile can see them.

## Put it on GitHub Pages

1. Create a new repository on GitHub, for example `ai101-lab`.
2. In this folder, run (with your own user name):

   ```sh
   git init -b main
   git add .
   git commit -m "AI101 Image Lab"
   git remote add origin https://github.com/YOUR-NAME/ai101-lab.git
   git push -u origin main
   ```

3. On GitHub open **Settings > Pages**, set **Source** to *Deploy from a branch*,
   choose `main` and `/ (root)`, and save.
4. After a minute or so the site is at `https://YOUR-NAME.github.io/ai101-lab/`.

## Run it on your computer

Opening `index.html` directly will not work, because browsers block modules and
model files on `file://` pages. Start a small server instead:

```sh
python3 -m http.server 8000
```

Then open <http://localhost:8000>. The camera needs `https://` or `localhost`.

## Where things are

| File | What it does |
| --- | --- |
| `js/config.js` | Settings that are easy to change. **Start here.** |
| `js/model.js` | The AI: features, network, training, checking, predicting |
| `js/dataset.js` | Classes, pictures and labels |
| `js/camera.js`, `js/images.js` | Camera, cropping, sample shapes |
| `js/charts.js` | Learning curves |
| `js/views/` | One file for each page |
| `js/db.js` | Saving in the browser |
| `models/mobilenet/` | MobileNet v1 0.25, the ready-trained base model |
| `lib/tf.min.js` | TensorFlow.js 4.22.0 |

## Ideas for students

1. Train twice with learning rates 0.0001 and 0.1. How do the curves differ?
2. Train with 5 pictures per class, then 50. What happens to the check accuracy?
3. Record every picture with the same background, then test somewhere else. Why does it get worse?
4. Add a "Nothing" class. Does the live test improve?
5. In `buildNetwork` (`js/model.js`), add a second dense layer or a dropout layer.
6. In `trainModel`, add a flipped copy of each study picture (data augmentation).
   Keep flipped copies out of the check pictures. Why does that matter?

TensorFlow.js and MobileNet are by Google, under the Apache License 2.0.
