# Team Conventions

Shared rules so that each of us can build our module without waiting for the others.
If you need to change something here, say so in the group first.

## Ports

| Part | Address |
|---|---|
| Backend (Express) | http://localhost:3001 |
| Frontend (Vite) | http://localhost:5173 – requests to `/api` are forwarded to the backend |

## Roles

Exactly these strings: `'parent'`, `'specialist'`, `'child'`. The role comes from the `users` table, never from the request.

## Protecting a route

Every route except `POST /api/auth/login` and `GET /api/health` needs `requireAuth`.

```js
const { requireAuth, requireRole } = require('../middleware/authMiddleware');

// Any logged-in user
router.get('/something', requireAuth, handler);

// Only some roles (others get 403)
router.post('/something', requireAuth, requireRole('parent', 'specialist'), handler);
```

After `requireAuth`, `req.user` is:

```js
{ id, name, role }            // parent, specialist
{ id, name, role, childId }   // child – childId is children.id of their own record
```

`req.user.id` is always `users.id`. For a child, use `req.user.childId` when you need the `children.id`.

## Child access (M2, HIVE-61)

Routes with `:childId` must also check the user's relationship to the child (SDD Section 4) with the `canAccessChild` middleware, after `requireAuth`:

- parent → only their own child (`children.parent_id`)
- specialist → only a child they are currently linked to (`links` table, checked on every request)
- child → only themself, and only where the SDD access column allows it (`canAccessChild.allowChild`)

```js
const canAccessChild = require('../middleware/canAccessChild');

router.get('/children/:childId/observations', requireAuth, canAccessChild, handler);
router.get('/children/:childId/events', requireAuth, canAccessChild.allowChild, handler);
```

For a route that identifies a record by its own ID (for example `/observations/:observationId`), first load the record, set `req.params.childId` to its child, and then call `canAccessChild`.

## Errors

Always JSON in the form `{ "error": "Message shown to the user." }`

| Status | When |
|---|---|
| 400 | Invalid or missing data |
| 401 | No token, or the token is invalid or expired |
| 403 | Logged in, but not allowed to do this |
| 404 | Record not found |

Success: `200` with data, `201` with the created record, `204` with no body after a delete.

## Database

- Table and column names are exactly as in SDD Section 3 (snake_case).
- Add new tables in `server/db.js` **after** every table they reference (`users`, then `children`, then the rest).
- In `server/seed.js`, add your table to the **front** of `TABLES_IN_DELETE_ORDER` so it is emptied before the tables it references.
- Seed data is synthetic only. Demo accounts are listed in the README.

## Frontend API calls

All requests go through the shared helper `client/src/api.js` (added in HIVE-55). It adds the token and turns error responses into a thrown `Error` with the server's message.

## Git

- Branch: `HIVE-xx-short-description`, commit: `HIVE-xx Short description`.
- Never push to `main`. Open a pull request, add the other two members as reviewers and tell the group.
- Before opening a pull request, merge the latest `main` into your branch and check that it still runs.
- Merge only after the other two members approve and CI passes. Start the merge commit message with the Jira key (`HIVE-xx Merge pull request …`) and delete the branch after merging.
