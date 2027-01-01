---
name: release
description: Test, commit and push the current changes, wait for Vercel, check the live site and report the links.
disable-model-invocation: true
---

# Release

Put the finished work in this folder live. Pushing to `main` updates the real site that patients use.

This releases work that is already built. It does not approve a new feature: for that, follow "How to work" in `CLAUDE.md`.

1. **Look.** Run `git fetch`, `git status -sb` and `git diff`. If there is nothing to commit or push, skip to step 6. If you are not on `main`, GitHub has commits this folder lacks, or a change looks unrelated or unfinished, stop and ask.
2. **Protect.** The repository is public. Stop if the changes contain a password, key, patient name or phone number, or any `.env` file except `.env.example`.
3. **Test.** Run these at the same time, and stop if any fails:
   - `npm test -- --exclude "**/.claude/**"`
   - `npx eslint src tests scripts`
   - `npm run typecheck`

   Then run `npm run build`. If booking code or SQL changed, also run `npm run test:race`.
4. **Database.** If there is a new file in `supabase/migrations/`, it must run on the live Supabase before the push. Ask for a yes first, naming the file, unless the user already approved that file. Never run a file twice. Check that existing bookings are unchanged.
5. **Commit and push.** Update `CLAUDE.md` if the change made it out of date. Add files by name, commit with a plain message that says what changed for users, and run `git push origin main`. Never force.
6. **Check the live site.** Run `npm run check:live`. It waits for Vercel, then tests the pages without saving a booking. If it fails, say so first and do not call the release finished.
7. **Report** in simple words: what changed, the commit link, the test results, anything not tested, and these links:
   - Patients: https://doctor-booking-app-delta.vercel.app
   - Staff: https://doctor-booking-app-delta.vercel.app/staff
