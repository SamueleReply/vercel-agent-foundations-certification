# Ship It Shop — Vercel Agent Foundations Certification

A Next.js e-commerce app used as the hands-on project for the Vercel Agent Foundations Certification. The storefront brand is **Ship It Shop**; the backend it talks to is the Vercel Swag Store API.

The repo has two layers:

1. **A working storefront** — products, search, product pages, cart, promotions, and categories, backed by the live Vercel Swag Store API. There is no local product or cart database; reads happen in Server Components and mutations go through Server Actions, so the deployment-protection secret never reaches the client.
2. **Two durable AI agents** built on the Workflow SDK and AI SDK 7: a customer-facing **shopping agent** (storefront chat, robot icon in the header) and an employee-facing **store admin agent** (`/admin`). See [Agents](#agents).

## Tech stack

- **Next.js 16** (App Router) with **React 19**
- **TypeScript** (`strict`), `@/*` path alias → project root
- **Tailwind CSS v4** + **shadcn/ui** (new-york style); `lucide-react` icons
- **AI SDK 7** (`ai`, `@ai-sdk/react`) with models routed through **Vercel AI Gateway**
- **Workflow SDK** (`workflow`, `@ai-sdk/workflow`) for durable, resumable agents
- **Vercel Sandbox** (`@vercel/sandbox`) for the admin agent's computation and memory
- **pnpm** (see `pnpm-lock.yaml`)

## Getting started

Prerequisites: Node.js 22+ and [pnpm](https://pnpm.io).

```bash
pnpm install
cp .env.example .env.local   # then fill in ADMIN_PASSWORD (see below for the rest)
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

Model calls and the admin sandbox authenticate with the Vercel OIDC token. Link the project and pull a development token (it expires after 12 hours, so pull again when AI Gateway or Sandbox calls start failing with auth errors):

```bash
vercel link
vercel env pull .env.local
```

AI Gateway free credit needs a payment method on the Vercel team before the first model call works.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `BYPASS_SECRET` | If the API is protected | Vercel deployment-protection bypass secret. Sent as the `x-vercel-protection-bypass` header on every API call. Server-only — never give it a `NEXT_PUBLIC_` prefix. |
| `API_BASE_URL` | No | Override the backend API base URL. Defaults to `https://vercel-agentic-swag-store-api.vercel.app/api`. |
| `ADMIN_PASSWORD` | Yes | Password for `/admin`. Server-only; never in source. With it unset, nobody can sign in. The login cookie stores a SHA-256 derived token, not the password. Also set in Vercel (Production and Preview as a secret, Development as plain). |
| `VERCEL_OIDC_TOKEN` | Locally | Authenticates AI Gateway and Vercel Sandbox. Pulled by `vercel env pull`; managed automatically on Vercel. |
| `NEXT_PUBLIC_SITE_URL` | No | Public site URL used for metadata. Defaults to `http://localhost:3000`. |

`.env.local` is gitignored; `.env.example` is the redacted template.

## Agents

Both agents are `WorkflowAgent`s running inside Vercel Workflows: every model call and tool call is a durable step that is retried on transient failure, and each chat turn is a run whose output stream can be reattached after a dropped connection or page refresh (`WorkflowChatTransport` + a `getRun` stream route). Tool results come back as typed `ok / failure` objects, so invalid input, missing records, empty results and service errors are reported instead of being papered over.

| | Shopping agent | Store admin agent |
| --- | --- | --- |
| Where | Storefront chat panel | `/admin` (password gate, API routes check the same cookie) |
| Workflow | `lib/workflows/chat-flow.ts` | `lib/workflows/admin-chat-flow.ts` |
| Routes | `/api/chat`, `/api/chat/[id]/stream` | `/api/admin/chat`, `/api/admin/chat/[id]/stream` |
| Tools | `searchProducts`, `getAllCategories`, `getProductDetails`, `returnOrder` (`lib/tools.ts`) | `getSupportTickets`, `getReturnsHistory`, `getInventoryStock`, `getSalesAnalytics`, catalog search, `bash`, `saveMemory` (`lib/admin-tools.ts`) |
| Extras | Product cards and detail in chat; returns run as their own workflow (`lib/workflows/return-flow.ts`) with one step per side effect | Back-office data is read-only; arithmetic and joins run in Vercel Sandbox; memory lives in the sandbox |

The two conversations are kept apart: separate workflows, separate tools, separate storage keys, and the stream routes refuse to serve the other agent's runs.

**Returns.** `returnOrder` validates the order, starts `returnWorkflow` and answers as soon as it has started, so the chat confirms the filing immediately. The workflow runs notify-customer, pre-authorize-refund and file-return as separate retried steps; a retry resumes after the steps that already completed instead of repeating them. A second request for the same order attaches to the run already in progress.

**Admin sandbox and memory.** One persistent, named sandbox holds `memory.md`, the full data each tool fetched (`data/*.json`) and scratch space for `bash`. The workflow reads `memory.md` in application code at the start of every turn and puts it in the agent's instructions; a missing file means an empty memory. The agent adds to it with `saveMemory`. No application secret is ever written into the sandbox.

## Design decisions

- **shadcn/ui instead of AI Elements.** The chat shell uses the starter's primitives in `components/ai-elements/` (conversation, message, prompt input, suggestions), which are themselves shadcn/ui components. Everything built on top for this project (product cards and carousel, product detail, tables, command output, status and error states) is composed from shadcn/ui components in `components/ui/` rather than installing further AI Elements. This is a deliberate choice, not an omission.
- **Single-turn runs.** The client sends the full message history with each turn, so every turn runs on the latest deployment and no server-side chat store is needed. The conversation is kept in `sessionStorage` so it survives a refresh.
- **Tool results as data, not prose.** Tools return typed objects and the UI renders them as components; the model is told not to repeat them in text.

## Scripts

| Command | Description |
| --- | --- |
| `pnpm dev` | Start the dev server on http://localhost:3000 |
| `pnpm build` | Production build |
| `pnpm start` | Serve the production build |
| `pnpm lint` | Wired to `eslint .`, but ESLint is not installed yet — this fails until a linter is added |

There is no test framework configured.

## Project structure

```
app/
  (store)/                 # storefront route group
    page.tsx               # / — home (static)
    search/                # /search — dynamic, reads ?q & ?category
    products/[param]/      # /products/:idOrSlug — SSG product detail
  admin/                   # /admin chat + /admin/login
  api/
    chat/route.ts          # shopping agent: starts a durable run
    chat/[id]/stream/      # reattach to a shopping run's stream
    admin/chat/route.ts    # admin agent: starts a durable run (admin-only)
    admin/chat/[id]/stream/
  layout.tsx               # synchronous root layout (keeps routes statically renderable)
lib/
  api.ts                   # typed fetch wrapper for the Swag Store API (server-only)
  types.ts, format.ts      # shared types; formatPrice() — API prices are integer cents
  cart-*.ts                # cart token cookie + Server Actions
  models.ts                # AI Gateway model ids
  tools.ts, agent.ts       # shopping agent: tools and system prompt
  admin-tools.ts, admin-agent.ts, admin-sandbox.ts   # admin agent: tools, prompt, Vercel Sandbox
  tool-result.ts           # typed ok/failure tool results, retry classification, redaction
  admin-auth.ts, admin-request.ts, admin-actions.ts  # admin gate (ADMIN_PASSWORD)
  workflows/               # chat-flow, return-flow, admin-chat-flow (Workflow SDK)
components/
  chat/                    # durable chat shell + generative UI for tool results
  agent-chat.tsx, admin-agent-chat.tsx, ai-elements/ # chat entry points and primitives
  cart-*.tsx, header, footer, product-*, ...
proxy.ts                   # guards /admin pages
```

## How it works

### Storefront & data layer

`lib/api.ts` is a typed `fetch` wrapper that talks to the live Swag Store API and injects the `BYPASS_SECRET`. It's server-only by convention. Read endpoints use ISR (`next: { revalidate: 300, tags: [...] }`); stock checks and all cart endpoints use `cache: 'no-store'`. Cart mutations run as Server Actions and call `revalidateTag('cart')`.

The cart UUID issued by the API is stored in an `httpOnly` `cart_token` cookie (`lib/cart-token.ts`). `components/cart-provider.tsx` hydrates the cart on the client at mount and uses `useOptimistic` for snappy updates, so the root layout can stay synchronous and routes can render statically.

Render modes: `/` is **static** (`force-static`, `revalidate = 60`), `/products/[param]` is **SSG** (`generateStaticParams` + `generateMetadata`), and `/search` is **dynamic** (it reads `searchParams`).

### Admin

`/admin` is gated behind `/admin/login`. The password comes from `ADMIN_PASSWORD`; the session cookie holds a derived token, not the password. `proxy.ts` guards the pages and the admin API routes check the same cookie themselves. The chat posts to `/api/admin/chat`. See [Agents](#agents).

## Deployment

Deploys to [Vercel](https://vercel.com); merges to `main` redeploy. Set `ADMIN_PASSWORD` (and `BYPASS_SECRET` if the store API is protected) in the project's environment variables. AI Gateway and Vercel Sandbox authenticate with the deployment's OIDC token, so no extra key is needed on Vercel. After changing Production variables, redeploy. `images.remotePatterns` in `next.config.mjs` is whitelisted for the Vercel Blob hosts the API serves product images from.
