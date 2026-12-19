// The kept sign-in, for use with no internet. Pure functions: app.js reads the browser and acts.

// Reads the member (id and email) from the text of the sign-in that the library keeps in the browser.
// The time of the sign-in does not matter here. Missing, damaged or memberless text gives null, never an error.
export function keptMember(text) {
  try {
    const user = JSON.parse(text || "null")?.user;
    if (!user || typeof user.id !== "string" || typeof user.email !== "string" || !user.id || !user.email) return null;
    return { id: user.id, email: user.email };
  } catch { return null; }
}

// What to show at the start: "app" or "login".
// The app shows with a saved copy and a kept member, even when the sign-in has run out.
export function startView({ saved, member, signedOut, refused }) {
  return saved && member && !signedOut && !refused ? "app" : "login";
}

// Whether changes and loading may go to Supabase: "sync" only after the sign-in was renewed.
// A kept member alone says "wait": the database would refuse the request.
export function syncState({ renewed }) {
  return renewed ? "sync" : "wait";
}
