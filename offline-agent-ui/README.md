# Multimodal AI Agent

The app runs as a single Node.js web service: the backend serves this frontend and sends text, image, and PDF requests to Google's Gemini API. It does not need Ollama or a local database.

## Deploy from GitHub with Render

1. Push this repository to GitHub and create a free API key in [Google AI Studio](https://aistudio.google.com/apikey).
2. In Render, choose **New → Blueprint** and select this repository. Render reads the root `render.yaml` and builds both the frontend and backend.
3. In the new service's environment settings, add `GEMINI_API_KEY` with your Google AI Studio key. Keep it on the server; do not add it to frontend environment variables or commit it.
4. Open the Render service URL. The frontend and `/api/chat` endpoint are served from the same origin.

GitHub Pages only hosts static files; it cannot run the Node API or safely keep a Gemini key private. Deploy the full-stack service on Render (or another Node.js host) instead.

## Run locally

Use Node.js 20 or newer. From the repository root, install and build:

```sh
npm --prefix agent-backend install
npm --prefix offline-agent-ui install
npm --prefix offline-agent-ui run build
```

Set `GEMINI_API_KEY` in your shell, then start the server:

```sh
npm --prefix agent-backend start
```

For frontend development, start the backend in one terminal and run `npm run dev` from `offline-agent-ui` in another. Vite proxies `/api` requests to the local backend.

The chat accepts text, JPEG/PNG/WebP images, and PDFs up to 10 MB. The email form is only a local display identity, not authentication. Chat history is kept in the current page session.
