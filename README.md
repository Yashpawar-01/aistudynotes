# AI Study Hub

The app is served from `index.html`; its Vercel serverless endpoints are in
`api/generate.js` and `api/roadmap.js`. No build step is required.

## Deploy on Vercel

Import this project in Vercel from a Git repository, or run `npx vercel` from
this folder and follow the prompts. To enable Gemini-powered notes and
roadmaps, add `GEMINI_API_KEY` in the Vercel project's environment variables,
then redeploy. Get a key at https://aistudio.google.com/apikey.

`GEMINI_MODEL` is optional and defaults to `gemini-2.5-flash`. Without
`GEMINI_API_KEY`, the app's client-side basic note and roadmap fallbacks remain
available.

## Local development

Run `npx vercel dev` from this folder. Set `GEMINI_API_KEY` in the environment
to enable the AI endpoints.
