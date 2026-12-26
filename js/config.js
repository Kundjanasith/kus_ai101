// Change these numbers and names to make the lab your own.
export const CONFIG = {
  firstClasses: ['Class A', 'Class B'], // classes a new user starts with
  maxClasses: 8,                        // one colour per class (see --c0…--c7 in css/style.css)
  minPerClass: 5,                       // labelled pictures each class needs before training

  epochs: 20,
  learningRate: 0.001,
  batchSize: 8,
  checkSplit: 0.2,                      // share of pictures kept for checking

  hiddenUnits: 64,                      // size of the layer we train
  threshold: 60,                        // % sure the model must be before it answers
  recordEvery: 200,                     // milliseconds between pictures while recording

  imageSize: 224,                       // MobileNet expects 224 x 224 pictures
  baseModel: 'models/mobilenet/model.json',
  featureLayer: 'global_average_pooling2d_1',
};
