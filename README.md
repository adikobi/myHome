# הבית הבא שלי – מעקב והשוואת דירות

Static app (no build step) → GitHub Pages. Firebase Auth + Firestore.

## Setup
1. Firebase Console → create project → add Web app → paste config into `js/firebase-config.js`.
2. Authentication → enable **Google** and **Email/Password**; add your `USER.github.io` under Authorized domains.
3. Firestore Database → create → Rules:
```
rules_version = '2';
service cloud.firestore { match /databases/{d}/documents {
  match /apt_finder_users/{uid}/{document=**} { allow read, write: if request.auth != null && request.auth.uid == uid; }
  // read-only share links: anyone with the (unguessable) token can read, only the owner can write
  match /shares/{token} {
    allow get: if true;
    allow create: if request.auth != null && request.resource.data.owner == request.auth.uid;
    allow update, delete: if request.auth != null && resource.data.owner == request.auth.uid;
  }
  match /shares/{token}/{col}/{id} {
    allow read: if exists(/databases/$(database)/documents/shares/$(token));
    allow write: if request.auth != null && get(/databases/$(database)/documents/shares/$(token)).data.owner == request.auth.uid;
  }
}}
```
4. Push the folder to GitHub → Settings → Pages → deploy from branch root.

## Map (search `@S:` in files)
- `index.html`: auth, dashboard, dialog-apartment, dialog-tags
- `css/styles.css`: tokens, base, controls, auth, toolbar, cards, table, dialogs
- `js/app.js`: imports, defaults (tags/statuses), state, utils, auth, data, filters, cards, table, render, form, tags, events
- Data: `apt_finder_users/{uid}/apartments/{id}`, `.../meta/tags`, `.../meta/share {token}`; shared mirror `shares/{token}/apartments/{id}`, `shares/{token}/meta/tags`
- Sharing: owner clicks שיתוף → link `?share=TOKEN` (read-only, no sign-in). Data is mirrored to `shares/{token}` while the owner edits; cancelling deletes the mirror.
- Fields: `built` (שטח בנוי, used for ₪/מ״ר), `total` (שטח כולל); legacy `size` is read as `built`.
