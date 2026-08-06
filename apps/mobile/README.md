# TaskNest Mobile (Expo)

Milestone M15 mobile foundation — an Expo (React Native + TypeScript) client for the
TaskNest API, wired to `@tasknest/shared` contracts.

## Run it

From the monorepo root:

```bash
pnpm install
pnpm --filter @tasknest/mobile start
```

Then press `a` (Android emulator), `i` (iOS simulator) or `w` (web). The app is an
Expo Router app, so routes live in `app/` and are edited in place.

## Environment

The API base URL is read from `EXPO_PUBLIC_API_URL` (Expo inlines `EXPO_PUBLIC_*`
at build time). Copy `.env.example` to `.env.local` and adjust if your API is not
reachable at the default:

```bash
EXPO_PUBLIC_API_URL=http://10.0.2.2:4000
```

`10.0.2.2` is the host loopback from the Android emulator. For a physical device
use your machine's LAN IP. The public route path (`/api/v1`) is appended
automatically from `API_BASE_PATH` in `@tasknest/shared` — do not include it in
`EXPO_PUBLIC_API_URL`.

## Scripts

```bash
pnpm --filter @tasknest/mobile start        # Expo dev server
pnpm --filter @tasknest/mobile typecheck    # strict TypeScript (no emit)
pnpm --filter @tasknest/mobile lint         # expo lint
pnpm --filter @tasknest/mobile web          # expo start --web
```

## Structure

```
app/
  _layout.tsx           Root: SafeArea + theme + Query providers, auth gate (Stack.Protected)
  +not-found.tsx
  (auth)/
    _layout.tsx          Public stack (headerShown: false)
    login.tsx            Login form → services/auth.login() (validated via zod)
    change-password.tsx  Placeholder for the forced-reset flow (M16)
  (app)/
    _layout.tsx          Protected stack (headerShown: false)
    (tabs)/
      _layout.tsx        Role-aware tab bar (STUDENT vs TEACHER tab sets)
      index.tsx          Dashboard       manage.tsx   tasks.tsx
      calendar.tsx       notifications.tsx            profile.tsx (Sign out)
src/
  components/
    common/              Screen, ScreenHeader, EmptyState
    ui/                  AppTextInput, AppButton (a11y labels, 48px touch targets)
  config/env.ts          EXPO_PUBLIC_API_URL + API_BASE_PATH resolution
  constants/             storage keys, route strings
  lib/
    queryClient.ts       TanStack Query defaults (401-aware retry)
    theme/
      tokens.ts          Single source of truth (dark-first MD3 token set)
      theme.ts           buildPaperTheme() + useTokens()/useScheme() hooks
      Provider.tsx       PaperProvider + StatusBar scheme bridge
  services/
    http.ts              Axios instance, auth header, 401 single-flight refresh,
                         envelope parsing, ApiError normalization
    schemas.ts           Zod schemas for AuthUser/TokenPair/LoginResponse/failure envelope
    auth.ts              login(), logout()
    tokens.ts            expo-secure-store wrapper + access-token cache
  store/
    auth.ts              Zustand session store (user + status, no tokens in state)
    theme.ts             Zustand theme store (dark default, system option)

```

## Architecture summary

- **Theme**: dark-first MD3 tokens in `src/lib/theme/tokens.ts` are the single source
  of truth. Paper reads them via `buildPaperTheme()`; screens read them via
  `useTokens()` and never use raw hex. `themeStore.mode` (`dark` default, `light`,
  `system`) drives the scheme bridge.
- **Navigation**: Expo Router with `(auth)` / `(app)` groups. A root `Stack.Protected`
  pair renders exactly one group depending on the session status
  (`bootstrapping → splash gate`). Logging out flips the gate back to `(auth)`.
- **Auth**: access + refresh tokens live only in `expo-secure-store`; the Zustand store
  holds just `status` + `user`. On cold start the store hydrates from SecureStore.
- **API**: `http.ts` wires `baseURL = EXPO_PUBLIC_API_URL + /api/v1`, attaches
  `Authorization: Bearer`, and on 401 does a single-flight `/auth/refresh` retry
  (else signs out). Every typed response is validated against Zod schemas built on the
  `@tasknest/shared` envelope (`ApiSuccess`/`ApiFailure`) and auth types.

## Testing & CI

- `pnpm --filter @tasknest/mobile typecheck` and `pnpm --filter @tasknest/mobile lint`
  must stay green (no `as any`).
- EAS build / dev-client APK smoke is deferred to M20 (needs an EAS account).

## See also

`docs/MOBILE.md` (architecture) and `packages/shared/src/api/*` (wire contracts).