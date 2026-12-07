# הבית הבא שלי – מעקב והשוואת דירות

Static app (no build step) → GitHub Pages. Firebase Auth + Firestore.

## Setup
1. Firebase Console → create project → add Web app → paste config into `js/firebase-config.js`.
2. Authentication → enable **Google** and **Email/Password**; add your `USER.github.io` under Authorized domains.
3. Firestore Database → create → Rules:
```
rules_version = '2';
service cloud.firestore { match /databases/{d}/documents {
  match /users/{uid}/{document=**} { allow read, write: if request.auth != null && request.auth.uid == uid; }
}}
```
4. Push the folder to GitHub → Settings → Pages → deploy from branch root.

## Map (search `@S:` in files)
- `index.html`: auth, dashboard, dialog-apartment, dialog-tags
- `css/styles.css`: tokens, base, controls, auth, toolbar, cards, table, dialogs
- `js/app.js`: imports, defaults (tags/statuses), state, utils, auth, data, filters, cards, table, render, form, tags, events
- Data: `users/{uid}/apartments/{id}`, `users/{uid}/meta/tags`
