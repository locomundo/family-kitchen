// Supabase project settings. The publishable key is meant to be public:
// the database's access rules (supabase/schema.sql) decide who can read or change anything.
window.KITCHEN_CONFIG = {
  supabaseUrl: "https://mbdjgqvxhijrqespqbvw.supabase.co",
  supabaseKey: "sb_publishable_FJTfW2UaOBH0LO9yemdmSQ_RMz9_lHi",
  emailLogin: true,  // true = sign in with an emailed code (needs SMTP set up in Supabase); false = email + password
};
