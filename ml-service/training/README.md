# Teaching the photo model to say "this is not a crop"

The model in `models/best.onnx` knows 144 crop classes and nothing else, so it must call a tree or a
wall one of those 144. AI Help now protects against this (see `photo.py`), but the model itself should
be trained again.

## What to change in the dataset

1. **Add one new class folder: `Not_Crop___Other`** in `train`, `val` and `test`.
   Put 3,000 to 6,000 mixed photos in it: garden and road trees, grass, weeds, flowers, people, hands,
   walls, floors, vehicles, animals, sky, medicine bottles, screenshots, papers.
   About one third should be trees and plants, because those are the hardest.
   The app understands any class name that starts with `Not_Crop`, so no code change is needed.
2. **Add real field photos.** Today the training photos are mostly single leaves on a plain
   background. Aim for at least 100 phone photos per important class (cotton, wheat, rice, maize,
   sugarcane), taken in real fields.
3. **Split by source, not at random.** Photos of the same leaf or the same field must all be in `train`
   or all in `test`. A random split puts near copies in both and makes the accuracy look too good.
4. Join classes that are the same thing (for example `Wheat___Scab` and `Wheat___Fusarium_Head_Blight`,
   or `Sugarcane___Rust` and `Sugarcane___Red_Rust`), and remove `Wheat___Wheat_Disease`.

## Training (Google Colab, GPU)

```python
!pip install ultralytics
from ultralytics import YOLO
model = YOLO("yolo11m-cls.pt")
model.train(data="/content/dataset_ready", epochs=40, imgsz=256, batch=64, patience=8,
            degrees=20, fliplr=0.5, flipud=0.2, scale=0.6, hsv_h=0.02, hsv_s=0.5, hsv_v=0.5, erasing=0.3)
model.export(format="onnx", imgsz=256)
```

Copy `best.onnx` into `models/`, write the new class names to `models/labels.json`, and update
`models/metrics.json`.

## Before showing it to a client

Run `python check_photos.py my_photos` with photos the model has never seen. Trust that number, not the
accuracy printed during training.

Note: YOLO11 from Ultralytics is under the AGPL-3.0 licence. Check its terms before selling a closed-source product.
