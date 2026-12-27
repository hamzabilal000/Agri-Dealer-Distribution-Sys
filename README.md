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
2. **Medicine:** comes only from the shop's own stock, must contain the right active ingredient, and is never an expired one.
3. **Dose and price:** calculated in code, never by the language model. An unknown dose shows "see label".
4. **Bills, payments, stock and prices:** prepared as a card. Nothing is saved until Confirm is pressed.

## Tests

```bash
cd backend    && npm test                                  # needs MongoDB
cd ml-service && pip install pytest httpx2 && python -m pytest tests
cd ml-service && python check_photos.py my_photos          # accuracy on your own photos, needs GEMINI_API_KEY
```

To retrain the photo model, see `ml-service/training/README.md`.
