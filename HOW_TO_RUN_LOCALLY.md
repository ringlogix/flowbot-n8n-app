# How to Run Locally (with an existing n8n instance)

This guide explains how to install and test **n8n-nodes-flowbotai** against a local n8n instance that already has a custom extensions folder configured.

---

## Prerequisites

| Requirement | Version |
|-------------|---------|
| Node.js | ≥ 18 |
| npm | ≥ 8 |
| n8n (self-hosted) | ≥ 1.0.0 |

Your n8n instance must have a **custom extensions folder** set.  
This is controlled by the `N8N_CUSTOM_EXTENSIONS` environment variable (or the matching setting in your n8n config).  
If you are not sure what it is, check how you start n8n — it looks like:

```
N8N_CUSTOM_EXTENSIONS=/path/to/my/custom-nodes
```

---

## Option A — Install via the packed tarball (recommended for quick testing)

### 1. Build the package and produce a tarball

```bash
# Inside the repo root
npm install          # install dev dependencies (first time only)
npm run build        # compile TypeScript → dist/ and copy codex JSON files
npm pack             # creates n8n-nodes-flowbotai-<version>.tgz
```

The tarball (`n8n-nodes-flowbotai-3.0.18.tgz` or similar) will appear in the repo root.

### 2. Install the tarball into n8n's custom extensions folder

```bash
cd /path/to/your/n8n/custom-nodes   # your N8N_CUSTOM_EXTENSIONS folder

# Initialise package.json if the folder is new
npm init -y

# Install from the local tarball (adjust the path as needed)
npm install /path/to/flowbot-n8n-app/n8n-nodes-flowbotai-3.0.18.tgz
```

### 3. Start (or restart) n8n

```bash
n8n start
```

The nodes will appear inside n8n under the **FlowbotAI** category.

---

## Option B — `npm link` (best for active development)

`npm link` creates a symlink so changes you build are instantly available without reinstalling.

### 1. Register the package globally

```bash
# Inside the repo root
npm install
npm run build
npm link            # registers n8n-nodes-flowbotai as a global symlink
```

### 2. Link it into n8n's custom extensions folder

```bash
cd /path/to/your/n8n/custom-nodes
npm init -y         # only needed once
npm link n8n-nodes-flowbotai
```

### 3. Start n8n

```bash
n8n start
```

### 4. Iterating after a code change

```bash
# Inside the repo root — recompile only, no relinking needed
npm run build
# Then restart n8n
```

---

## Option C — Point N8N_CUSTOM_EXTENSIONS directly at the repo (simplest)

If your n8n version supports it you can skip the custom-nodes folder entirely and point directly at the repo's `dist/`:

```bash
N8N_CUSTOM_EXTENSIONS=/path/to/flowbot-n8n-app n8n start
```

n8n will read `package.json` → `n8n.nodes` / `n8n.credentials` from that directory.  
After each `npm run build` just restart n8n.

---

## Verifying the nodes appear in n8n

1. Open n8n in the browser (default: http://localhost:5678).
2. Create a new workflow and open the node picker.
3. Search for **FlowbotAI** — you should see:
   - **FlowbotAI Create Ticket Trigger**
   - **FlowbotAI Update Ticket Trigger**  (listed as "Update Ticket Trigger")
   - **FlowbotAI Send Agent Response**

If the nodes do not appear, check:
- n8n was restarted **after** installation.
- The custom extensions folder path is correct (`N8N_CUSTOM_EXTENSIONS`).
- `dist/` exists in the repo (run `npm run build` if not).

---

## Using ngrok for public webhook URLs

FlowbotAI's backend needs to reach your local n8n over the internet to deliver webhook events.  
By default n8n generates webhook URLs with `http://localhost:5678`, which the backend cannot reach.  
Use **ngrok** (or any other tunnel) to expose your local n8n and then tell n8n to use that URL.

### 1. Start ngrok (in a separate terminal)

```bash
ngrok http 5678
```

Copy the forwarding URL, e.g. `https://fefc-2a09-bac6-da84-261e-00-3cc-2a.ngrok-free.app`

### 2. Set the webhook base URL before starting n8n

**PowerShell (Windows):**
```powershell
# n8n 2.x uses WEBHOOK_URL (no N8N_ prefix)
$env:WEBHOOK_URL = "https://<your-subdomain>.ngrok-free.app"
n8n start
```

**bash (Linux / macOS):**
```bash
WEBHOOK_URL=https://<your-subdomain>.ngrok-free.app n8n start
```

> **Version note:** Older n8n versions (< 1.0) use `WEBHOOK_URL`. Newer versions may use `N8N_WEBHOOK_URL`.  
> If one doesn't work, try the other — or set both to be safe.

n8n will now generate webhook URLs using the ngrok domain.  
You can verify this in the n8n terminal log — look for the `[CreateTicketTrigger] sample-perform request` line and confirm `webhookUrl` shows the ngrok address, not `localhost`.

> **Note:** ngrok free tier assigns a new URL every time you restart the tunnel.  
> You must update `N8N_WEBHOOK_URL` and restart n8n each time the ngrok URL changes.  
> A paid ngrok plan with a static domain avoids this.

---

## Setting up credentials

1. In n8n go to **Credentials → Add Credential → FlowbotAI**.
2. Enter your **API Key** from the FlowbotAI dashboard.
3. Click **Test** — a green checkmark confirms connectivity.

---

## Running tests (unit tests, no n8n needed)

```bash
npm test            # runs Jest — 40 tests across 4 suites
npm run lint        # ESLint check
```

---

## Useful scripts summary

| Command | What it does |
|---------|-------------|
| `npm run build` | Clean + compile TypeScript + copy codex JSON into `dist/` |
| `npm pack` | Bundle into a `.tgz` tarball for installation |
| `npm test` | Run all Jest unit tests |
| `npm run lint` | ESLint check against n8n code standards |
| `npm link` | Register as a global symlink for local development |
