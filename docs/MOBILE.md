# TaskNest — React Native (Expo) Frontend Architecture

Companion to `docs/API.md` / `docs/BACKEND.md`. Target: Android-first, dark-first, one-handed mobile.

---

## 1. Technology roles (as used)

| Dependency | Role |
|---|---|
| Expo SDK + Expo Router | File-based navigation, dev/build tooling |
| React Native Paper | **Component system** (the one theming source of truth — MD3) |
| NativeWind | **Layout utilities only** (spacing/flex) — never semantic/`components`; token payloads forwarded to Paper (ADR-1, see §5) |
| Zustand | Client/UI state (session flag, theme, preferences) |
| TanStack Query | All server state/caching/mutations |
| Expo SecureStore | Access + refresh tokens |
| react-native-mmkv | Non-secret cache: dashboard snapshot, filters, query persistence |
| React Hook Form + Zod | Forms, matched to `@tasknest/shared` schemas |
| Axios | HTTP + interceptors |
| expo-notifications / expo-document-picker / expo-file-system | Notifications / teacher attachment pick |

---

## 2. Folder structure

```
tasknest/apps/mobile/
├── app/                              ← Expo Router (routes only, no logic)
│   ├── _layout.tsx              Root: providers (Query, Store, Theme), auth gate
│   ├── +not-found.tsx
│   │
│   ├── (auth)/                   Public stack
│   │   │   _layout.tsx           Stack: headerShown false
│   │   ├── login.tsx
│   │   └── change-password.tsx   (forced first-login)
│   │
│   └── (app)/                     Protected stack
│       │   _layout.tsx           Stack with modal config
│       ├── (tabs)/
│       │   │   _layout.tsx       Role-aware Tab bar
│       │   ├── dashboard.tsx     student home
│       │   ├── manage.tsx        teacher home
│       │   ├── tasks.tsx
│       │   ├── calendar.tsx
│       │   ├── notifications.tsx
│       │   └── profile.tsx
│       ├── task/
│       │   ├── [id].tsx          detail (modal or push)
│       │   └── create.tsx        (teacher, modal sheet)
│       └── announcement/[id].tsx
│
├── src/
│   ├── components/               ← pure presentational, driven by props
│   │   ├── ui/                   Paper + tw wrapper primitives (Button, Text, TextInput, Chip)
│   │   ├── common/               ScreenHeader, SafeScreen, EmptyState, SkeletonCard, ErrorState, ConfirmDialog
│   │   ├── task/                 TaskCard TaskList PriorityBadge StatusChip DueBadge AttachmentRow FilterSheet
│   │   ├── calendar/             MiniCalendar DayMarker DayStrip
│   │   ├── dashboard/            WidgetCard SectionHeader AnnouncementRow
│   │   └── notifications/        NotificationRow
│   ├── features/                 ← screens + hooks per domain
│   │   ├── auth/                 login, changePassword, useLogin, useRefresh
│   │   ├── dashboard/            useDashboard
│   │   ├── tasks/                useTasks, useTask, useTaskActions, useProgress
│   │   ├── calendar/             useCalendar
│   │   ├── notifications/        useNotifications, useMarkRead
│   │   └── profile/
│   ├── hooks/                    shared: useRefreshOnFocus, usePagination, useDebounce
│   ├── services/                 API client + endpoint groups (see §6)
│   │   ├── http.ts
│   │   ├── auth.ts   users.ts   dashboard.ts
│   │   ├── tasks.ts  announcements.ts  notifications.ts  devices.ts
│   ├── store/                    zustand: auth.ts theme.ts ui.ts prefs.ts
│   ├── lib/
│   │   ├── queryClient.ts        TanStack customizations + single-flight refresh
│   │   ├── theme/
│   │   │   ├── theme.ts          MD3 tokens (dark-first)
│   │   │   ├── global.css        CSS variables consumed by nativewind.config
│   │   │   └── Provider.tsx      PaperProvider + scheme bridge
│   │   ├── mmkv.ts               MMKV instances + persistence (synced with store)
│   │   └── notifications.ts      expo-notifications handlers
│   ├── types/                    re-export @shared/types + route-param types
│   ├── constants/                routes, queryKeys, filter options, labels
│   ├── config/                   env.ts (EXPO_PUBLIC_*), touchTargets, animation tokens
│   └── utils/                    date.ts (due helpers), format.ts, role.ts
├── assets/
├── tailwind.config.js            ← consumers of theme tokens (mapping to CSS vars)
├── app.json                      package name, notifications icon, scheme, splash
├── eas.json
└── package.json
```

---

## 3. Navigation architecture

Single root; the branch you get is decided on auth, then on role.

```
Root (stack, headerShown:false)
├── (auth)        → /login, /change-password      [guest]
└── (app)         → when session exists
    └── (tabs)     → role-based Tab bar
        STUDENT:  Dashboard | Tasks | Calendar | Notifications | Profile
        TEACHER:  Manage | Subjects | Notifications | Profile
        (guard: tab sets built per role — two Tab.Screen configs, no dual apps)
        +modals/text: task/create (presentation 'modal'/'sheet'), task/[id] (push within stack)
```

- **Auth gate:** `RootLayout` reads `useSession()` (zustand) while `isBootstrapping` renders splash; otherwise renders the correct group. No route when token exists and the user shouldn't see another.
- **Typed routes** (`expo-router` typed), typed params for `/task/[id]`.
- **Deep links** for future (push tap → `/task/{id}`).

---

## 4. State management strategy

**Split rules (never violated):**
- Server data ⇒ **TanStack Query**.
- UI ephemera ⇒ **Zustand**.
- Tokens & refresh lifecycle ⇒ **SecureStore + a thin `session` zustand flag** (no token in app state).

**TanStack Query:**
- Query keys strictly namespaced: `['tasks', filters]`, `['task', id]`, `['dashboard']`, `['notifications', {unread}]`.
- Default config: retry (with 401-aware guard), staleTime 30s (dashboard 60s), onBackground refetch.
- Mutations: optimistic `setQueryData` for student status + mark-read; invalidate lists on create/update.
- `placeholderData` + skeleton states instead of spinners.

**Zustand stores:**
- `authStore`: `{ user, status, hasHydrated, isBootstrapping, signIn, signOut, setUser }` — persisted  partially (only user object) to MMKV via `zustand/middleware persist` with syncStorage.
- `themeStore`: `mode` (`dark` default) + system.
- `prefsStore`: dashboard layout prefs, sort/filter defaults (non-server).
- `uiStore`: toasts and transient sheet state.

---

## 5. Theme architecture (dark-first)

```
src/lib/theme/theme.ts      ← MD3 Paper theme (dark default): color.primary, surface, elevation, etc.
src/lib/theme/global.css    ← CSS variables mirroring the SAME tokens (--color-primary, --sp-4)
tailwind.config.js           ← maps NativeWind to the CSS vars (bg-primary, shadow-card)
src/lib/theme/Provider.tsx   ← ThemeProvider(Paper, scheme) applies scheme → toggles vars + Paper dark/light
```

- **Single source of truth:** tokens defined in `theme.ts`; CSS vars + tailwind alias **derive from it** (generated/commented in sync). Any change lands in both; mismatch fails a CI check.
- **Dark-first:** default `mode='dark'`; optional system/light override stored in `themeStore`. Paper `dark` theme + NativeWind `dark:` variants mirror each other; contrast + focusable sizes come from tokens (A11y).
- All components use **semantic** tokens only — never raw hex in screens.

---

## 6. API layer

```
lib/queryClient.ts ──▶ http.ts (axios instance)
                        ├── baseURL: EXPO_PUBLIC_API_URL (ws-less, /api/v1)
                        ├── request interceptor: attach accessToken (SecureStore read async via in-memory cache)
                        ├── response interceptor:
                        │   401 → single-flight refresh (queue)
                        │       → /auth/refresh → retry original 1×
                        │       → fail ⇒ logout + redirect (auth)
                        │   403 PASSWORD_CHANGE_REQUIRED ⇒ route change-password
                        └── normalize error: ApiError { code, fields, message } → UI texts
endpoint groups:   auth.ts (login, refresh, logout, changePassword)
                   users.ts / dashboard.ts / tasks.ts / announcements.ts / notifications.ts / devices.ts
```

- Every response **validated against @shared Zod schemas** — the client never trusts the wire.
- Mutations carry `{ onSuccess: invalidate(['tasks']) }` adjacent to the call (in features/* hooks), encapsulation of cache shape.
- Auth recovery is centralized in `http.ts`, so screens never re-pedal routing.

---

## 7. Component hierarchy

```
RootLayout
└── Providers (QueryClient, ThemeProvider, ToastProvider, SafeAreaProvider)
    ├── (tabs)
    │   ├── index.tsx → DashboardScreen
    │   │     ├── SectionCard (due today)
    │   │     │     └── TaskCard[](status, badge, press → /task/:id)
    │   │     ├── SectionCard (upcoming)      └── TaskCard
    │   │     ├── SectionCard (announcements)  └── AnnouncementRow
    │   │     └── RecentNotifications list
    │   ├── tasks.tsx → TaskListScreen
    │   │     ├── FilterSheet (subject/type/status/priority)  ← sheet state in prefsStore
    │   │     └── TaskList → TaskCard[]   (SkeletonCard while loading, EmptyState)
    │   ├── calendar.tsx → CalendarScreen
    │   │     └── MiniCalendar + DayStrip (deadline markers)
    │   ├── notifications.tsx → NotificationList → NotifcationRow[] (mark-read on tap)
    │   └── profile.tsx
    ├── create.tsx → TaskForm (RHF + Zod, segmented by type, ImagePicker → attachments)
    ├── task/[id].tsx → TaskDetailScreen
    │      ├── TaskHeader (title, subject, teacher, priority, due)
    │      ├── description (Markdown)
    │      ├── FileChip[] (download/open)
    │      └── statusActions (In-Progress/Complete) [student] ; ManageMenu [teacher]→ ConfirmDialog (close/delete)
    └── announcement/[id].tsx → AnnouncementDetail
```

- **Presentational purity:** buttons/input live under `components/ui`, screens only compose.
- **Role wrapper:** a `useRole()` hook feeds conditional rendering through a tiny `<RoleGate role="TEACHER">` wrapper; branch logic stays at the top of the render so children remain simple.
- **Lists:** FlatList + `getItemLayout`; no ScrollView-in-ScrollView.

---

## 8. Key conventions

- Env: `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_FCM_*` — no secrets in client.
- All date formatting in `utils/format.ts` (UTC→local, `relative` week).
- No conditional imports of feature screens; route modules only imported through `app/`.
- Accessibility: `accessibilityLabel` required on every pressable; targets ≥ 44pt.
- Naming: files `kebab-case` for folders, component files `PascalCase.tsx`, hooks `useX` camelCase.

---

## 9. Questions resolved while designing (raised in ARCH v1)

- `NativeWind` and `Paper` **do not conflict**: Paper renders; NativeWind only spaces/sizes; both read from one token set. (If the team still feels friction, fall back to Paper-only + a couple utility components — this decision is captured in an ADR, not in the code.)
- Notifications "feed" is **server truth**, never mirrored into store — badge count stays in a tiny `notificationStore.unread` that invalidates with the query.