# GitHub Pages preview

The workflow in `../.github/workflows/deploy-pages.yml` builds and deploys a static preview for `https://mannuchoo.github.io/vibrantcalmness/`.

In the repository's **Settings → Pages**, set the build and deployment source to **GitHub Actions**. Each push to `main` then publishes the frontend.

GitHub Pages does not run the Express API or PostgreSQL. Data-backed screens, bookings, marketplace orders, and admin actions need the backend to be deployed separately. Once it is available, add a repository Actions variable named `NEXT_PUBLIC_API_URL` containing the public API base URL ending in `/api`, then rerun the deployment workflow.

To run the full application locally, configure `server/.env` and follow the root README.
