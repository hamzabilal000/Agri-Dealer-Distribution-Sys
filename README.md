# Agri Dealer Distribution System (Vehari Zarai Corporation)

Shop software for a pesticide, seed and fertilizer dealer: stock, bills, udhaar khata, cash book, purchases,
branches, reports, and AI Help in English, Urdu and Roman Urdu.

| Part | Folder | Port |
| --- | --- | --- |
| Screens (React + Vite) | `frontend` | 5173 |
| API (Express + MongoDB) | `backend` | 5005 |
| AI Help (FastAPI, Gemini, YOLO11 ONNX) | `ml-service` | 8000 |

## Run it on your computer

Copy `.env.example` to `.env` in each folder and fill it in. On Windows, double-click `start-local.bat`.
Or use three terminals:

```bash
cd ml-service && pip install -r requirements.txt && uvicorn app:app --port 8000
cd backend    && npm install && npm run dev
cd frontend   && npm install && npm run dev
```

## Settings that must be right

- `AI_SERVICE_KEY`: the same long random text in `backend` and `ml-service`. Online, AI Help does not answer without it.
- `GEMINI_API_KEY` (in `ml-service`): turns on smart mode. Without it AI Help works in basic mode and asks more questions.
- `ADMIN_USERNAME`, `ADMIN_PASSWORD` (in `backend`): used only once, when the database has no users.
- `VITE_API_URL` (in `frontend`): must end with `/api`.

## How AI Help decides

1. **Photo:** Gemini first says what the photo shows. A tree, person or object is refused. Only a real crop goes on,
   and the trained model gives a second opinion. When the two do not agree, the answer is marked "not sure".
2. **Understanding (the gate in `ml-service/shop.py`, `treat`):** a medicine is shown only when the user's own words clearly name the
   crop and the problem, or when the user taps "yes" on a question. Gemini's guess alone is never enough.
   An unknown word, "ulli" (only "fungus"), "keera" (only "insect"), "nahi", or two problems at once always lead to a question.
   "jesi cheez" or "shayad", only "sundi", or a pest that does not live on that crop (`HOSTS` in `ml-service/briefs.py`) also lead to a question.
   The first answer starts with a short briefing: signs, cause, what to do (`ml-service/briefs.py`). An agriculture officer should read that file once.
3. **Learning:** when a user explains a new local word, it is listed under "New words". It is used only after somebody approves it.
4. **Medicine:** comes only from the shop's own stock, must contain the right active ingredient, and is never an expired one.
5. **Dose and price:** calculated in code, never by the language model. An unknown dose shows "see label".
6. **Bills, payments, stock and prices:** prepared as a card. Nothing is saved until Confirm is pressed.

## Tests

```bash
cd backend    && npm test                                  # needs MongoDB
TEST_MONGODB_URI="mongodb://127.0.0.1:27018/gv_test?replicaSet=rs0" npm test   # also tests that money saves fully or not at all
cd ml-service && pip install pytest httpx2 && python -m pytest tests
cd ml-service && python check_photos.py my_photos          # accuracy on your own photos, needs GEMINI_API_KEY
```

To retrain the photo model, see `ml-service/training/README.md`.

## Backups

The database is backed up every night from a separate **private** repository. Its README explains how to run and restore a backup.
This repository is public: never put a backup, a password or the database address here.

## Products from the shop's register

`backend/src/data/register-products.json` holds the 316 product names from the handwritten register.

- **Load register products** (button on the Inventory page, admin only) does the same as the file below. It disappears once they are loaded.
- `load-register-products.bat` hides the sample products and shows these instead. It lists every change and asks first.
- `undo-register-products.bat` brings the old products back.

The register has no price, stock, company or strength, so these start at 0. In Inventory, tick **Price missing**
to see what is left. Names that were hard to read have `checkName: true` in the database; the page number is in the product notes.
